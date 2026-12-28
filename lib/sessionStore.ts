/**
 * Session history, kept in localStorage beside progress (progressStore.ts).
 *
 * A session runs from a Start until the user leaves the practice screens for
 * Home. Practising again from the review page (Retry, Next) carries on the same
 * session as a new run, so a session that began on one commandment and went on
 * through several is one record. Each run keeps what happened in it, in order.
 * Saved after every change, so a closed tab keeps what had happened (its
 * `endedAt` stays missing).
 *
 * The questions these records answer are in docs/session-history.md.
 */
import { loadSettings } from './progressStore';
import { storageKey } from './catechism';
import type { Level } from './levels';

const STORAGE_KEY = 'catechism-voice-sessions-v1';

/** Where the session was started. */
export type SessionOrigin = 'jump-in' | 'categories' | 'catechism' | 'window' | 'rerun';
/** How a run began: the session's first run, or a button on the review page. */
export type RunVia = 'start' | 'retry-below-gold' | 'retry-ungraded' | 'next';

/**
 * Something that happened to a question, in order:
 * answer: graded (`box`: typed or edited in the text box rather than spoken as is);
 * skip: moved on without an answer; restart: the answer thrown away and the question asked again;
 * retry: Retry tapped on a result, asking the question again (its next answer replaces this one in the session);
 * too-long: the mic was open for the longest allowed, so the recording was thrown away and the question asked again;
 * cut-short: Next tapped on a result, before the countdown or reading aloud ended.
 */
type PlainEvent = 'skip' | 'restart' | 'retry' | 'too-long' | 'cut-short';
export type SessionEvent =
  | { kind: 'answer'; q: number; at: string; level: Level; box?: boolean }
  | { kind: PlainEvent; q: number; at: string };

export interface SessionRun {
  via: RunVia;
  title: string;
  /** The questions the run was set, in the order asked. */
  ids: number[];
  startedAt: string;
  endedAt?: string;
  /** Every question was reached and answered (or skipped) before the review page. */
  completed?: boolean;
  /** Learning options in force when the run started. */
  handsFree: boolean;
  editBeforeSubmit: boolean;
  events: SessionEvent[];
}

export interface SessionRecord {
  id: string;
  from: SessionOrigin;
  /** The session this one re-ran, when started from session history. */
  rerunOf?: string;
  startedAt: string;
  endedAt?: string;
  runs: SessionRun[];
}

export function loadSessions(): SessionRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(window.localStorage.getItem(storageKey(STORAGE_KEY)) ?? '[]') as SessionRecord[];
  } catch {
    return [];
  }
}

export function saveSessions(sessions: SessionRecord[]): void {
  try {
    window.localStorage.setItem(storageKey(STORAGE_KEY), JSON.stringify(sessions));
  } catch {
    // storage full or blocked - the session just isn't kept
  }
}

export function clearSessions(): void {
  try {
    window.localStorage.removeItem(storageKey(STORAGE_KEY));
  } catch {
    // blocked storage - nothing was kept anyway
  }
  activeId = null;
}

// The session in progress; null on Home and before the first Start.
let activeId: string | null = null;

export function activeSessionId(): string | null {
  return activeId;
}

/** Changes the session in progress and saves it; does nothing outside a session. */
function update(change: (s: SessionRecord, run: SessionRun | undefined) => void): void {
  if (!activeId) return;
  const sessions = loadSessions();
  const s = sessions.find((x) => x.id === activeId);
  if (!s) return;
  change(s, s.runs[s.runs.length - 1]);
  saveSessions(sessions);
}

function newRun(via: RunVia, title: string, ids: number[], now: string): SessionRun {
  const settings = loadSettings();
  return { via, title, ids, startedAt: now, handsFree: settings.nextWait !== 'never', editBeforeSubmit: settings.answerStyle === 'review', events: [] };
}

/** A Start: ends any session still open and begins a new one with its first run. */
export function beginSession(from: SessionOrigin, title: string, ids: number[], rerunOf?: string, now = new Date()): string {
  endSession(now);
  const at = now.toISOString();
  // Start times are unique enough: two Starts can't fall in the same millisecond.
  const id = at;
  saveSessions([...loadSessions(), { id, from, ...(rerunOf && { rerunOf }), startedAt: at, runs: [newRun('start', title, ids, at)] }]);
  activeId = id;
  return id;
}

/** Retry or Next on the review page: the session carries on with another run. */
export function beginRun(via: RunVia, title: string, ids: number[], now = new Date()): void {
  update((s) => s.runs.push(newRun(via, title, ids, now.toISOString())));
}

export function logEvent(e: { kind: PlainEvent; q: number } | { kind: 'answer'; q: number; level: Level; box?: boolean }, now = new Date()): void {
  update((_, run) => run?.events.push({ ...e, at: now.toISOString() } as SessionEvent));
}

/** The run reached the review page. */
export function endRun(completed: boolean, now = new Date()): void {
  update((_, run) => {
    if (!run || run.endedAt) return;
    run.endedAt = now.toISOString();
    if (completed) run.completed = true;
  });
}

/** Back on Home: the session is over. */
export function endSession(now = new Date()): void {
  update((s, run) => {
    const at = now.toISOString();
    if (run && !run.endedAt) run.endedAt = at;
    s.endedAt = at;
  });
  activeId = null;
}

// --- reading ------------------------------------------------------------------

/** The answer that counts for each question in a run: its latest, so a retry replaces the answer before it. */
export function lastAnswers(run: SessionRun): Map<number, Level> {
  const out = new Map<number, Level>();
  for (const e of run.events) if (e.kind === 'answer') out.set(e.q, e.level);
  return out;
}

/** Questions set in a run that it never answered or skipped. */
export function unreached(run: SessionRun): number[] {
  const seen = new Set(run.events.filter((e) => e.kind === 'answer' || e.kind === 'skip').map((e) => e.q));
  return run.ids.filter((id) => !seen.has(id));
}
