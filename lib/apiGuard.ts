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

/** Calls each IP may make. A hands-free session checks for voice commands after each phrase, hence transcribe's numbers. */
export const LIMITS = {
  transcribe: { perMinute: 60, perDay: 1500 },
  tts: { perMinute: 60, perDay: 1500 },
  feedback: { perMinute: 20, perDay: 300 },
} satisfies Record<string, Limit>;

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Past this many tracked IPs, finished windows are cleared out so memory can't grow without end. */
const PRUNE_AT = 5000;

interface Window {
  start: number;
  count: number;
}

/** A counter of calls per key in fixed windows. `now` is passed in so the self-test can move time. */
export function createLimiter(limit: Limit) {
  const minute = new Map<string, Window>();
  const day = new Map<string, Window>();
  const current = (map: Map<string, Window>, key: string, length: number, now: number) => {
    if (map.size > PRUNE_AT) map.forEach((w, k) => now - w.start >= length && map.delete(k));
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
  req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';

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
