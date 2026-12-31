/**
 * Limits on the routes that spend money or a monthly allowance or store something (speech-to-text, the Google voice, sync), so a script can't use them up:
 *
 *  - Only the app's own pages may call them: a POST must carry an Origin header matching the site.
 *    This stops other websites using them through a visitor's browser; a script can fake the header,
 *    which the limits below are for.
 *  - Each IP address gets a number of calls a minute and a day, per route.
 *
 * On Cloudflare the minute limit is also counted by its rate limiter (`ratelimits` in wrangler.jsonc), as
 * each of the many short-lived copies of the server has its own memory.
 *
 * ponytail: the day limit lives in the server's memory only, so each copy counts on its own and a restart
 * forgets it. The spend limit on the OpenAI account is the hard stop; for a true day limit, keep the
 * counts in a database.
 */
import { NextRequest, NextResponse } from 'next/server';
import { bindings, onCloudflare } from './cloudflare';

export interface Limit {
  perMinute: number;
  perDay: number;
}

/**
 * Calls each IP may make. Generous, because a class or a church on one Wi-Fi shares an IP address:
 * one learner answers about twice a minute.
 */
export const LIMITS = {
  answers: { perMinute: 60, perDay: 2000 },
  tts: { perMinute: 120, perDay: 4000 },
  lab: { perMinute: 10, perDay: 200 },
  // A sync is two or three calls, as the app opens and as each session ends.
  sync: { perMinute: 90, perDay: 3000 },
  // Usernames, the leaderboard and the review page: one or two calls after each sync, and one each time the leaderboard opens.
  profile: { perMinute: 90, perDay: 3000 },
  // Grade reports, feedback and reporting a name. Each call can send an email to support, out of an allowance of about 100 a day for everyone.
  report: { perMinute: 5, perDay: 30 },
} satisfies Record<string, Limit>;

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Past this many tracked callers, finished windows are cleared out (at most once a minute) so memory can't grow without end. */
const PRUNE_AT = 5000;

interface Window {
  start: number;
  count: number;
}

/** A counter of calls per key in fixed windows. `now` is passed in so the self-test can move time. */
export function createLimiter(limit: Limit) {
  const minute = new Map<string, Window>();
  const day = new Map<string, Window>();
  let prunedAt = 0;
  const current = (map: Map<string, Window>, key: string, length: number, now: number) => {
    if (map.size > PRUNE_AT && now - prunedAt >= MINUTE) {
      prunedAt = now;
      minute.forEach((w, k) => now - w.start >= MINUTE && minute.delete(k));
      day.forEach((w, k) => now - w.start >= DAY && day.delete(k));
    }
    let w = map.get(key);
    if (!w || now - w.start >= length) map.set(key, (w = { start: now, count: 0 }));
    return w;
  };
  const wait = (w: Window, length: number, now: number) => Math.ceil((w.start + length - now) / 1000);
  /** 0 if the call may go ahead (and counts it), else the seconds until it may. */
  return (key: string, now = Date.now()): number => {
    const d = current(day, key, DAY, now);
    const m = current(minute, key, MINUTE, now);
    if (d.count >= limit.perDay) return wait(d, DAY, now);
    if (m.count >= limit.perMinute) return wait(m, MINUTE, now);
    d.count += 1;
    m.count += 1;
    return 0;
  };
}

const limiters = Object.fromEntries(
  Object.entries(LIMITS).map(([name, limit]) => [name, createLimiter(limit)])
) as Record<keyof typeof LIMITS, ReturnType<typeof createLimiter>>;

/** True if the request came from a page on this site. */
export function sameSite(origin: string | null, host: string | null): boolean {
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Cloudflare sets cf-connecting-ip, which is only trusted there: anywhere else the caller could write it themselves. */
const ipOf = (req: NextRequest) => callerKey((onCloudflare() && req.headers.get('cf-connecting-ip')) || 'unknown');

/**
 * Who the limits count as one caller: an IPv4 address, or an IPv6 address's first four groups (its /64),
 * since one home or phone is given a whole /64 and could otherwise use a fresh address for every call.
 */
export function callerKey(ip: string): string {
  if (!ip.includes(':')) return ip;
  if (ip.includes('.')) return ip.slice(ip.lastIndexOf(':') + 1); // an IPv4 address written as IPv6 (::ffff:1.2.3.4)
  const [head, tail = ''] = ip.split('::');
  const groups = head ? head.split(':') : [];
  const fill = 8 - groups.length - (tail ? tail.split(':').length : 0);
  const full = ip.includes('::') ? [...groups, ...Array(Math.max(fill, 0)).fill('0'), ...(tail ? tail.split(':') : [])] : groups;
  return full.slice(0, 4).map((g) => g.toLowerCase().replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

/** False if Cloudflare's rate limiter says this caller is over the minute limit; true anywhere else. */
async function underSharedLimit(route: keyof typeof LIMITS, key: string): Promise<boolean> {
  if (!onCloudflare()) return true;
  try {
    const env = await bindings<Record<string, { limit(o: { key: string }): Promise<{ success: boolean }> }>>();
    return (await env[`LIMIT_${route.toUpperCase()}`].limit({ key })).success;
  } catch (err) {
    console.error('rate limiter unavailable:', err);
    return true; // the count in memory still applies
  }
}

/** Call first in a guarded route: a response to send back if the call is refused, or null to go ahead. */
export async function guard(req: NextRequest, route: keyof typeof LIMITS): Promise<NextResponse | null> {
  if (!sameSite(req.headers.get('origin'), req.headers.get('host'))) {
    return NextResponse.json({ error: 'Not allowed.' }, { status: 403 });
  }
  const ip = ipOf(req);
  const wait = limiters[route](ip) || ((await underSharedLimit(route, ip)) ? 0 : 60);
  if (wait) {
    console.warn(`${route}: rate limit reached for one caller, retry in ${wait}s`);
    return NextResponse.json(
      { error: 'Too many requests. Wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(wait) } }
    );
  }
  return null;
}

/** True if the body says it is bigger than `max` bytes (checked before reading it). */
export const tooLarge = (req: NextRequest, max: number) => Number(req.headers.get('content-length') ?? 0) > max;
