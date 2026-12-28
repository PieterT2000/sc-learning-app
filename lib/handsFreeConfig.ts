/**
 * Listening thresholds and timings.
 *
 * - speechRmsThreshold: RMS amplitude (0..1) above which we consider the user
 *   to be speaking. The noise floor varies a lot by device and room - adjust
 *   this first if hands-free never detects speech, or never detects silence.
 * - stallMs: if nothing has been said this long, show a gentle nudge (keeps
 *   listening).
 * - minNoSpeechMs: however short the chosen wait, give at least this long to
 *   *start* answering before treating it as "no answer".
 * - maxRecordingMin: the longest the mic stays open for one answer, in minutes,
 *   not counting time paused. Past it the recording is thrown away (nothing is
 *   sent to speech-to-text) and the question is asked again. The Shorter's
 *   longest answers, about 100 words, take well under a minute to say; the
 *   Larger's, about 280 words, take three and a half at a slow 80 words a
 *   minute. /api/transcribe refuses anything much longer (MAX_AUDIO_BYTES).
 * - hintAfterMs: after this long listening, a note says a tap pauses.
 * - endWarningMs: this long before that limit, a note counts down to it.
 * - audioBitsPerSecond: low bitrate is plenty for speech.
 */
export const HANDS_FREE_CONFIG = {
  speechRmsThreshold: 0.02,
  stallMs: 5000,
  minNoSpeechMs: 10_000,
  maxRecordingMin: { shorter: 2, larger: 4 },
  hintAfterMs: 60_000,
  endWarningMs: 10_000,
  audioBitsPerSecond: 32_000,
};

/** How long a quiet pause lasts before the answer is checked (Options sheet). */
/** Whole seconds from 1 to 30, or 'forever'. */
export type ListenWait = `${number}` | 'forever';

export const DEFAULT_LISTEN_WAIT: ListenWait = '10';

/** The slider runs 1–30 seconds; one step past 30 is no limit. */
export const FOREVER_STEP = 31;

export const listenWaitStep = (w: ListenWait) => (w === 'forever' ? FOREVER_STEP : Number(w));
export const listenWaitFromStep = (n: number): ListenWait => (n >= FOREVER_STEP ? 'forever' : `${n}`);
/** A wait as the sliders show it: 10s, or ∞ for no limit. */
export const waitLabel = (w: ListenWait | NextWait) => (w === 'forever' || w === 'never' ? '∞' : `${w}s`);
export const secondsLabel = (n: string) => (n === '1' ? '1 second' : `${n} seconds`);

/** Any saved value as a valid wait: rounded and kept to 1–30 seconds, or the default if unreadable. */
export function normaliseListenWait(v: unknown): ListenWait {
  if (v === 'forever') return v;
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? `${Math.min(n, 30)}` : DEFAULT_LISTEN_WAIT;
}

/**
 * How long after a result, once it has been read out, the next question comes by itself: whole seconds from 0
 * (don't wait) to 30, or 'never' (wait for Next). The ring around the medal counts it down.
 */
export type NextWait = `${number}` | 'never';

export const DEFAULT_NEXT_WAIT: NextWait = '5';

/** The slider runs 0–30 seconds; one step past 30 waits for Next. */
export const NEVER_STEP = 31;

export const nextWaitStep = (w: NextWait) => (w === 'never' ? NEVER_STEP : Number(w));
export const nextWaitFromStep = (n: number): NextWait => (n >= NEVER_STEP ? 'never' : `${n}`);
export const nextWaitMs = (w: NextWait) => (w === 'never' ? null : Number(w) * 1000);

export function normaliseNextWait(v: unknown): NextWait {
  if (v === 'never') return v;
  const n = typeof v === 'string' && v.trim() ? Math.round(Number(v)) : NaN;
  return Number.isFinite(n) && n >= 0 ? `${Math.min(n, 30)}` : DEFAULT_NEXT_WAIT;
}

export interface ListenTimings {
  /** Quiet after speaking that ends the answer. null = never. */
  trailingSilenceMs: number | null;
  /** Quiet with nothing said at all that counts as a miss. null = never. */
  noSpeechMs: number | null;
}

export function listenTimings(wait: ListenWait): ListenTimings {
  if (wait === 'forever') {
    return { trailingSilenceMs: null, noSpeechMs: null };
  }
  const ms = Number(wait) * 1000;
  return {
    trailingSilenceMs: ms,
    noSpeechMs: Math.max(ms, HANDS_FREE_CONFIG.minNoSpeechMs),
  };
}
