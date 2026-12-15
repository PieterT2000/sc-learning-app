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
 * - maxRecordingMs: failsafe in case silence is never detected (noisy room).
 *   Generous, because the longest answers run to about 100 words.
 * - maxRecordingForeverMs: the same failsafe when the user chose to wait
 *   forever, or is stopping the recording by hand.
 * - audioBitsPerSecond: low bitrate is plenty for speech, and keeps even a
 *   10-minute recording under the host's ~4.5 MB upload limit.
 * - resultCountdownMs: with Hands-free on, how long the ring around the medal
 *   takes to count down to the next question, once the result has been read
 *   aloud. Longer when there is more on screen to read.
 */
export const HANDS_FREE_CONFIG = {
  speechRmsThreshold: 0.02,
  stallMs: 5000,
  minNoSpeechMs: 10_000,
  maxRecordingMs: 3 * 60_000,
  maxRecordingForeverMs: 10 * 60_000,
  audioBitsPerSecond: 32_000,
  resultCountdownMs: { none: 3000, limited: 5000, full: 7000 },
};

/** How long a quiet pause lasts before hands-free checks the answer (Options sheet). */
export type ListenWait = '1.5' | '10' | '30' | 'forever';

export const DEFAULT_LISTEN_WAIT: ListenWait = '10';

export const LISTEN_WAITS: ReadonlyArray<{ id: ListenWait; label: string; blurb: string }> = [
  { id: '1.5', label: '1.5s', blurb: 'Quick-fire, for answers you know well' },
  { id: '10', label: '10s', blurb: 'Room to remember the next phrase' },
  { id: '30', label: '30s', blurb: 'Plenty of thinking time' },
  { id: 'forever', label: '∞', blurb: 'Only checks when you say “done” or tap Submit' },
];

export interface ListenTimings {
  /** Quiet after speaking that ends the answer. null = never. */
  trailingSilenceMs: number | null;
  /** Quiet with nothing said at all that counts as a miss. null = never. */
  noSpeechMs: number | null;
  maxRecordingMs: number;
}

export function listenTimings(wait: ListenWait): ListenTimings {
  if (wait === 'forever') {
    return {
      trailingSilenceMs: null,
      noSpeechMs: null,
      maxRecordingMs: HANDS_FREE_CONFIG.maxRecordingForeverMs,
    };
  }
  const ms = Number(wait) * 1000;
  return {
    trailingSilenceMs: ms,
    noSpeechMs: Math.max(ms, HANDS_FREE_CONFIG.minNoSpeechMs),
    maxRecordingMs: HANDS_FREE_CONFIG.maxRecordingMs,
  };
}
