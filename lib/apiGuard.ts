/**
 * Limits on the routes that spend money or a monthly allowance (speech-to-text, the Azure voice,
 * AI feedback), so a script can't use them up:
 *
 *  - Only the app's own pages may call them: a POST must carry an Origin header matching the site.
 *    This stops other websites using them through a visitor's browser; a script can fake the header,
 *    which the limits below are for.
 *  - Each IP address gets a number of calls a minute and a day, per route.
 *
 * ponytail: counts live in the server's memory, so each running instance counts on its own and a
 * restart forgets them. Enough to stop one person scripting the routes; for a hard cap across
 * instances, add a rate-limit rule in Vercel's Firewall or move the counts to a shared store.
 */
import { NextRequest, NextResponse } from 'next/server';

export interface Limit {
  perMinute: number;
  perDay: number;
}

/**
 * Calls each IP may make. Answers and voice-command checks count apart, as they use separate services.
 * Generous, because a class or a church on one Wi-Fi shares an IP address: one learner answers about
 * twice a minute and has a phrase checked for a voice command every few seconds.
 */
export const LIMITS = {
  answers: { perMinute: 60, perDay: 2000 },
  commands: { perMinute: 150, perDay: 5000 },
  tts: { perMinute: 120, perDay: 4000 },
  feedback: { perMinute: 30, perDay: 1000 },
  lab: { perMinute: 10, perDay: 200 },
  // Each call is one email to support, out of an allowance of about 100 a day for everyone.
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

/** Vercel sets x-real-ip and puts the caller first in x-forwarded-for. */
const ipOf = (req: NextRequest) =>
  callerKey(req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown');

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

/** Call first in a guarded route: a response to send back if the call is refused, or null to go ahead. */
export function guard(req: NextRequest, route: keyof typeof LIMITS): NextResponse | null {
  if (!sameSite(req.headers.get('origin'), req.headers.get('host'))) {
    return NextResponse.json({ error: 'Not allowed.' }, { status: 403 });
  }
  const wait = limiters[route](ipOf(req));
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
