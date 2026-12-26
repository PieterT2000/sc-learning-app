/**
 * Progress lives in localStorage (Supabase sync is Phase 2 - see
 * docs/production-roadmap.md). Each question keeps the highest level it has
 * been answered to (see lib/scoring.ts); a weaker later attempt doesn't take
 * that away, but is flagged.
 *
 * Streak figures are recorded but not shown: the streak and badge UI is hidden
 * until it's properly designed.
 */
import shorterQuestions from './seed.json';
import largerQuestions from './seed-larger.json';
import { catechism, storageKey } from './catechism';
import {
  DEFAULT_LISTEN_WAIT,
  DEFAULT_NEXT_WAIT,
  normaliseListenWait,
  normaliseNextWait,
  type ListenWait,
  type NextWait,
} from './handsFreeConfig';
import { LEVEL_BLURBS, LEVEL_LABELS, LEVEL_RANK, type Level } from './levels';
// Type only, so Home doesn't load the grading dictionary.
import type { WordOp } from './scoring';

const STORAGE_KEY = 'catechism-voice-progress-v4';
const LEGACY_STORAGE_KEY = 'catechism-voice-progress-v1';
const SETTINGS_KEY = 'catechism-voice-settings-v1';

/** How a question is marked: not tried, or the best level reached. */
export type Mark = 'new' | Level;

export const MARK_LABELS: Record<Mark, string> = { new: 'Not tried', ...LEVEL_LABELS };
export const MARK_BLURBS: Record<Mark, string> = { new: 'Not attempted yet', ...LEVEL_BLURBS };
export const MARK_RANK: Record<Mark, number> = { new: -1, ...LEVEL_RANK };

export interface QuestionStats {
  attempts: number;
  /** Highest level ever reached. */
  best: Level;
  /** Level of the most recent attempt. */
  last: Level;
  /** ISO timestamp of the most recent attempt (null for data carried over from v1). */
  lastAt: string | null;
  /** ISO timestamp of the first attempt; missing for data from before it was kept. */
  firstAt?: string | null;
  /** Every attempt, oldest first; missing for attempts made before it was kept. */
  history?: Attempt[];
}

/** One graded answer: its level, when it was given, and its word chips. */
export interface Attempt {
  level: Level;
  /** ISO timestamp. */
  at: string;
  /**
   * The answer's word chips as [op, word] (op as in WordOp: 0 correct, 1 extra,
   * -1 missing); missing for attempts made before chips were kept.
   */
  chips?: [WordOp, string][];
  /** The session it was given in (lib/sessionStore.ts); missing for answers from before sessions were kept. */
  session?: string;
}

export interface ProgressState {
  version: 4;
  streak: number;
  longestStreak: number;
  lastCompletedDate: string | null; // YYYY-MM-DD, local date of last finished session
  sessionsCompleted: number;
  totalAttempts: number;
  questions: Record<number, QuestionStats>;
}

function emptyState(): ProgressState {
  return {
    version: 4,
    streak: 0,
    longestStreak: 0,
    lastCompletedDate: null,
    sessionsCompleted: 0,
    totalAttempts: 0,
    questions: {},
  };
}

export function todayKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Whole calendar days from a to b (both YYYY-MM-DD). */
function daysBetween(a: string, b: string): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((Date.parse(b) - Date.parse(a)) / msPerDay);
}

/**
 * v1 stored one 0-100 "best" score per question and not which grading mode it
 * came from. 90+ is credited as Bronze, the lowest grade, so nobody is
 * over-credited; anything less counts as no grade.
 */
function migrateLegacy(raw: string): ProgressState {
  const state = emptyState();
  try {
    const legacy = JSON.parse(raw) as {
      streak?: number;
      lastCompletedDate?: string | null;
      bestScores?: Record<string, number>;
    };
    state.streak = legacy.streak ?? 0;
    state.longestStreak = state.streak;
    state.lastCompletedDate = legacy.lastCompletedDate ?? null;
    for (const [id, score] of Object.entries(legacy.bestScores ?? {})) {
      const level: Level = Number(score) >= 90 ? 'bronze' : 'none';
      state.questions[Number(id)] = { attempts: 1, best: level, last: level, lastAt: null };
      state.totalAttempts += 1;
    }
  } catch {
    // unreadable old data - start fresh
  }
  return state;
}

export function loadProgress(): ProgressState {
  if (typeof window === 'undefined') return emptyState();
  try {
    const raw = window.localStorage.getItem(storageKey(STORAGE_KEY));
    if (raw) return { ...emptyState(), ...(JSON.parse(raw) as Partial<ProgressState>) };
    // First run on v4: carry over v1 progress (the v1 key is left in place).
    const legacy = window.localStorage.getItem(storageKey(LEGACY_STORAGE_KEY));
    if (legacy) return migrateLegacy(legacy);
  } catch {
    // unreadable or blocked storage
  }
  return emptyState();
}

export function saveProgress(state: ProgressState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(STORAGE_KEY), JSON.stringify(state));
  } catch (err) {
    // Storage full: the old attempts' word chips are most of it, so let them go and keep the medals.
    // Blocked storage (a private window) throws too, but dropping chips there would only lose them.
    const full = err instanceof DOMException && (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    if (!full) return; // progress isn't kept
    while (dropOldChips(state)) {
      try {
        window.localStorage.setItem(storageKey(STORAGE_KEY), JSON.stringify(state));
        return;
      } catch {
        // still too big: drop more
      }
    }
  }
}

/**
 * Removes the word chips from the oldest half of all attempts that still have them, across every question,
 * so the newest answers keep theirs. False if there were none to remove.
 */
export function dropOldChips(state: ProgressState): boolean {
  const withChips = Object.values(state.questions)
    .flatMap((q) => q.history ?? [])
    .filter((h) => h.chips)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  withChips.slice(0, Math.ceil(withChips.length / 2)).forEach((h) => delete h.chips);
  return withChips.length > 0;
}

/** Clears every medal and attempt in the current catechism. Settings are kept. */
export function resetProgress(): void {
  try {
    window.localStorage.removeItem(storageKey(STORAGE_KEY));
    // Otherwise the old data would be carried over again on the next load.
    window.localStorage.removeItem(storageKey(LEGACY_STORAGE_KEY));
  } catch {
    // blocked storage - nothing was kept anyway
  }
}

// --- marks ------------------------------------------------------------------

export function questionMark(state: ProgressState, questionId: number): Mark {
  return state.questions[questionId]?.best ?? 'new';
}

/** The most recent attempt fell short of the best one. */
export function isSlipping(state: ProgressState, questionId: number): boolean {
  const stats = state.questions[questionId];
  return !!stats && LEVEL_RANK[stats.last] < LEVEL_RANK[stats.best];
}

export function getMarkCounts(
  state: ProgressState,
  ids: number[] = getAllQuestions().map((q) => q.id)
): Record<Mark, number> {
  const counts: Record<Mark, number> = { new: 0, none: 0, bronze: 0, silver: 0, gold: 0 };
  for (const id of ids) counts[questionMark(state, id)]++;
  return counts;
}

/**
 * The lowest medal across these questions, or null while any of them has no
 * medal yet. A petal of the window, and its centre, colour in only then.
 */
export function lowestMedal(state: ProgressState, ids: number[]): Level | null {
  let low: Level | null = null;
  for (const id of ids) {
    const m = questionMark(state, id);
    if (m === 'new' || m === 'none') return null;
    if (!low || LEVEL_RANK[m] < LEVEL_RANK[low]) low = m;
  }
  return low;
}

/** When a question was first answered, in ms (0 if unknown). */
export function firstAnsweredAt(stats: QuestionStats): number {
  const at = stats.history?.[0]?.at ?? stats.firstAt ?? stats.lastAt;
  return at ? Date.parse(at) : 0;
}

/** Every attempt's time in ms, oldest first; a question with no attempts kept counts once, at its first answer. */
export function attemptTimes(state: ProgressState): number[] {
  return Object.values(state.questions)
    .flatMap((q) => (q.history?.length ? q.history.map((h) => Date.parse(h.at)) : [firstAnsweredAt(q)]))
    .sort((a, b) => a - b);
}

/** How long the window's replay runs: longer with more medals, from 3 to 10 seconds. */
export function replayMs(medals: number): number {
  return Math.min(10_000, 3_000 + medals * 70);
}

/**
 * Progress as it stood at time t (ms), for replaying the window's history.
 * Questions with every attempt kept show the best level reached by then;
 * older ones, with no attempts kept, show their best from their first answer.
 */
export function progressAt(state: ProgressState, t: number): ProgressState {
  const questions: Record<number, QuestionStats> = {};
  for (const [id, q] of Object.entries(state.questions)) {
    const kept = q.history?.filter((h) => Date.parse(h.at) <= t);
    if (kept?.length) {
      const best = kept.reduce((b, h) => (LEVEL_RANK[h.level] > LEVEL_RANK[b] ? h.level : b), kept[0].level);
      questions[Number(id)] = { ...q, best, last: kept[kept.length - 1].level, history: kept };
    } else if (!q.history?.length && firstAnsweredAt(q) <= t) questions[Number(id)] = q;
  }
  return { ...state, questions };
}

// --- recording --------------------------------------------------------------

/** Call after every graded answer (spoken or typed). */
export function recordAnswer(
  questionId: number,
  level: Level,
  diffs?: { op: WordOp; word: string }[],
  session?: string | null
): { before: Mark; after: Mark } {
  const state = loadProgress();
  const prev = state.questions[questionId];
  const before = questionMark(state, questionId);
  const best = prev && LEVEL_RANK[prev.best] > LEVEL_RANK[level] ? prev.best : level;

  const now = new Date().toISOString();
  state.questions[questionId] = {
    attempts: (prev?.attempts ?? 0) + 1,
    best,
    last: level,
    lastAt: now,
    // Older data has no first attempt: its last attempt is the earliest date known.
    firstAt: prev ? prev.firstAt ?? prev.lastAt : now,
    // Every attempt's chips stay in localStorage (a few hundred bytes each, so thousands of attempts
    // fit); if storage fills, save() drops the older ones.
    history: [
      ...(prev?.history ?? []),
      {
        level,
        at: now,
        ...(diffs && { chips: diffs.map((d): [WordOp, string] => [d.op, d.word]) }),
        ...(session && { session }),
      },
    ],
  };
  state.totalAttempts += 1;
  saveProgress(state);

  return { before, after: best };
}

/** Call once when a full session (every question in the set) finishes. */
export function recordSessionComplete(now: Date = new Date()): void {
  const state = loadProgress();
  const today = todayKey(now);
  state.sessionsCompleted += 1;

  // Several sessions on one day count as one streak day.
  if (state.lastCompletedDate !== today) {
    const consecutive =
      !!state.lastCompletedDate && daysBetween(state.lastCompletedDate, today) === 1;
    state.streak = consecutive ? state.streak + 1 : 1;
    state.lastCompletedDate = today;
  }
  state.longestStreak = Math.max(state.longestStreak, state.streak);
  saveProgress(state);
}

// --- settings (kept separate from progress) ---------------------------------

export interface Settings {
  /** Speak, speak and edit the words before submitting ('review'), or type (the microphone is never opened). */
  answerStyle: AnswerStyle;
  /** How long a quiet pause lasts before the answer is checked. */
  listenWait: ListenWait;
  /**
   * What the result shows besides the grade: the answer given, marked word by word with a tip on improving it,
   * and the catechism's answer.
   */
  showMarked: boolean;
  showCorrect: boolean;
  /** Read out whatever the result shows, in place of the two choices below. */
  readScreen: boolean;
  /** What the result says after the grade: how to improve the answer, and the catechism's answer. */
  sayTip: boolean;
  sayCorrect: boolean;
  /** Read each question aloud as it is asked. */
  readQuestion: boolean;
  /** How long after the result the next question comes by itself. */
  nextWait: NextWait;
  /** Voice commands ("Submit", "Skip", "Restart", "End session"). */
  voiceCommands: boolean;
}

export type AnswerStyle = 'hands-free' | 'review' | 'type';

const DEFAULT_SETTINGS: Settings = {
  answerStyle: 'hands-free',
  listenWait: DEFAULT_LISTEN_WAIT,
  showMarked: true,
  showCorrect: false,
  readScreen: false,
  sayTip: true,
  sayCorrect: false,
  readQuestion: true,
  nextWait: DEFAULT_NEXT_WAIT,
  voiceCommands: false,
};

export function loadSettings(): Settings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return normaliseSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/**
 * Choices saved by older versions: a feedback level (full, limited or none, and before those brief, repeat and
 * full-repeat), "read answer back" and "hands-free".
 */
function fromOldSettings(saved: Record<string, unknown>): Partial<Settings> {
  const old: Partial<Settings> = {};
  const level = saved.feedbackLevel;
  if (typeof level === 'string') {
    old.showMarked = level !== 'none';
    old.sayTip = !['none', 'limited', 'brief', 'repeat'].includes(level);
  }
  if (saved.readAnswer === true || level === 'repeat' || level === 'full-repeat') old.sayCorrect = true;
  if (saved.handsFree === false) old.nextWait = 'never';
  return old;
}

/** Whatever was saved, by this version or an older one, as a full set of settings. */
export function normaliseSettings(saved: Record<string, unknown>): Settings {
  const out: Settings = { ...DEFAULT_SETTINGS, ...fromOldSettings(saved) };
  for (const key of Object.keys(out) as (keyof Settings)[]) {
    if (typeof saved[key] === typeof out[key]) Object.assign(out, { [key]: saved[key] });
  }
  if (!['hands-free', 'review', 'type'].includes(out.answerStyle)) out.answerStyle = DEFAULT_SETTINGS.answerStyle;
  out.listenWait = normaliseListenWait(saved.listenWait ?? out.listenWait);
  out.nextWait = normaliseNextWait(out.nextWait);
  return out;
}

export function saveSettings(patch: Partial<Settings>): Settings {
  const next = { ...loadSettings(), ...patch };
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: the change lasts until the page is reloaded.
  }
  return next;
}

// --- questions --------------------------------------------------------------

export interface CatechismQuestion {
  id: number;
  question: string;
  answer: string;
}

/** The current catechism's questions (lib/catechism.ts). */
export function getAllQuestions(): CatechismQuestion[] {
  return catechism === 'larger' ? largerQuestions : shorterQuestions;
}

/**
 * Returns the questions for a session: every question in the chosen set,
 * rotated to start where there's most to do - the first without a grade, or
 * failing that the first below Gold. A session is the whole set.
 *
 * `allowedIds`, when given, restricts the pool to those question ids (the
 * user's chosen question set - see lib/questionSets.ts).
 */
export function getSessionQuestions(allowedIds?: number[], inOrder = false): CatechismQuestion[] {
  const state = loadProgress();
  const allow = allowedIds && allowedIds.length > 0 ? new Set(allowedIds) : null;
  const all = getAllQuestions();
  const pool = allow ? all.filter((q) => allow.has(q.id)) : all;
  const total = pool.length;
  if (total === 0) return [];

  const rank = (q: CatechismQuestion) => MARK_RANK[questionMark(state, q.id)];
  // By default a session opens at the first question short of Bronze, then goes round; `inOrder`
  // keeps the questions as given (Jump in, which has chosen them and says where it starts).
  let start = inOrder ? 0 : pool.findIndex((q) => rank(q) < LEVEL_RANK.bronze);
  if (start === -1) start = pool.findIndex((q) => rank(q) < LEVEL_RANK.gold);
  if (start === -1) start = 0;

  return pool.map((_, i) => pool[(start + i) % total]);
}

export function getTotalQuestions(): number {
  return getAllQuestions().length;
}
