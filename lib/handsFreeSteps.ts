/**
 * The rules a Hands-Free session follows to decide what happens next. Kept apart from
 * components/HandsFreeMode.tsx, which does the mic, recording and speech, so they can be
 * checked without a browser (npm run test:handsfree).
 */
import { HANDS_FREE_CONFIG as CFG, type ListenTimings } from './handsFreeConfig';
import type { AnswerStyle } from './progressStore';

export type Phase =
  | 'off'
  | 'asking'
  | 'listening'
  | 'stalled'
  | 'capturing'
  | 'transcribing'
  | 'no-answer'
  | 'editing' // "Edit text before submitting", or typing because there's no mic / transcription
  | 'result';

export const isListeningPhase = (phase: Phase) => phase === 'listening' || phase === 'capturing' || phase === 'stalled';

/** A listen finished this soon after it began is too short a clip to transcribe (Submit tapped at once). */
export const MIN_ANSWER_MS = 500;
/** Misses in a row on one question before typing is offered instead of asking again. */
export const MISSES_BEFORE_TYPING = 2;
/** On a result, Submit turns into Next in place; a tap sooner than this is the second half of a double tap on Submit. */
export const NEXT_AFTER_RESULT_MS = 600;

/** One listen, as it goes. Times are in ms on the same clock (performance.now()). */
export interface Listen {
  startedAt: number;
  hasSpoken: boolean;
  /** When the current quiet after speaking began, or null while speaking or before anything was said. */
  silentSince: number | null;
}

export const newListen = (now: number): Listen => ({ startedAt: now, hasSpoken: false, silentSince: null });

/** Listening was on hold (muted, Settings open, app in the background) for `heldMs`: those don't count towards any wait. */
export function resumeListen(listen: Listen, heldMs: number): void {
  listen.startedAt += heldMs;
  if (listen.silentSince !== null) listen.silentSince += heldMs;
}

export type Outcome = 'answered' | 'no-answer';

/** What one sound-meter reading changes: the phase, the ring (0-1), or the listen ends. */
export interface FrameChange {
  phase?: 'capturing' | 'stalled';
  ring?: number;
  finish?: Outcome;
}

/**
 * Called for each reading of the mic's level while listening (updates `listen`). The answer ends on
 * quiet after speaking, a miss on quiet with nothing said, and either at the longest a listen may run.
 */
export function listenFrame(listen: Listen, speaking: boolean, now: number, t: ListenTimings, stallMs = CFG.stallMs): FrameChange {
  const change: FrameChange = {};
  if (speaking) {
    if (!listen.hasSpoken) {
      listen.hasSpoken = true;
      change.phase = 'capturing';
    }
    listen.silentSince = null;
    change.ring = 0;
  } else if (listen.hasSpoken) {
    if (listen.silentSince === null) listen.silentSince = now;
    else if (t.trailingSilenceMs !== null) {
      change.ring = Math.min(1, (now - listen.silentSince) / t.trailingSilenceMs);
      if (now - listen.silentSince > t.trailingSilenceMs) return { ...change, finish: 'answered' };
    }
  } else {
    if (now - listen.startedAt > stallMs) change.phase = 'stalled';
    if (t.noSpeechMs !== null && now - listen.startedAt > t.noSpeechMs) return { ...change, finish: 'no-answer' };
  }
  if (now - listen.startedAt > t.maxRecordingMs) change.finish = listen.hasSpoken ? 'answered' : 'no-answer';
  return change;
}

/** How a listen asked to finish actually finishes: an answer cut off at once is a miss. */
export const finishOutcome = (asked: Outcome, listenedMs: number): Outcome =>
  asked === 'answered' && listenedMs < MIN_ANSWER_MS ? 'no-answer' : asked;

/** What came back from a recording. */
export type Heard =
  | { kind: 'empty-recording' }
  | { kind: 'refused'; status?: number }
  | { kind: 'heard'; text: string; saidSubmit: boolean };

/**
 * After a recording: ask again, give up on speech for the session (typing from then on), open the
 * edit screen, or grade. A recording with no sound, or one the service refused as a file (400), is this
 * recording's fault, not an outage, so it is asked again. Just "Submit" is graded: they don't know it.
 */
export function afterListen(heard: Heard, answerStyle: AnswerStyle): 'ask-again' | 'speech-down' | 'edit' | 'grade' {
  if (heard.kind === 'empty-recording') return 'ask-again';
  if (heard.kind === 'refused') return heard.status === 400 ? 'ask-again' : 'speech-down';
  const said = heard.text.trim();
  if (!said && !heard.saidSubmit) return 'ask-again';
  return answerStyle === 'review' && said ? 'edit' : 'grade';
}

/** After the `misses`th miss in a row on a question. */
export const afterMiss = (misses: number): 'ask-again' | 'offer-typing' =>
  misses >= MISSES_BEFORE_TYPING ? 'offer-typing' : 'ask-again';

/** A question opens straight on the answer box, rather than reading it and then listening. */
export const opensTyped = (answerStyle: AnswerStyle, micAvailable: boolean, speechDown: boolean) =>
  answerStyle === 'type' || !micAvailable || speechDown;

/** Skip works until the answer is being checked. */
export const canSkip = (phase: Phase, listenFinished: boolean) =>
  !(phase === 'transcribing' || phase === 'result' || (isListeningPhase(phase) && listenFinished));

export const canRestart = (phase: Phase) => phase !== 'transcribing' && phase !== 'off';

/** The big middle button (and Enter): end the listen, submit the typed answer, go to the next question, or nothing. */
export function primaryAction(phase: Phase, msSinceResult: number): 'finish-listen' | 'submit-draft' | 'next' | null {
  if (isListeningPhase(phase)) return 'finish-listen';
  if (phase === 'editing') return 'submit-draft';
  if (phase === 'result' && msSinceResult > NEXT_AFTER_RESULT_MS) return 'next';
  return null;
}
