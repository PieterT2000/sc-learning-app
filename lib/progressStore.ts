/**
 * Progress lives in localStorage (Supabase sync is Phase 2 - see
 * docs/production-roadmap.md). Each question keeps the highest level it has
 * been answered to (see lib/scoring.ts); a weaker later attempt doesn't take
 * that away, but is flagged.
 *
 * Streak figures are recorded but not shown: the streak and badge UI is hidden
 * until it's properly designed.
 */
import seedQuestions from './seed.json';
import {
  DEFAULT_FEEDBACK_LEVEL,
  FEEDBACK_LEVELS,
  migrateFeedbackLevel,
  type FeedbackLevel,
} from './feedbackLevels';
import { DEFAULT_LISTEN_WAIT, normaliseListenWait, type ListenWait } from './handsFreeConfig';
import { LEVEL_BLURBS, LEVEL_LABELS, LEVEL_RANK, type Level } from './scoring';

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
  history?: { level: Level; at: string }[];
}

export interface ProgressState {
  version: 4;
  streak: number;
  longestStreak: number;
  lastCompletedDate: string | null; // YYYY-MM-DD, local date of last finished session
  sessionsCompleted: number;
  totalAttempts: number;
  questions: Record<number, QuestionStats>;
  /** When a bird was first caught in a shared picture of the window (components/WindowFullScreen.tsx). */
  birdFoundAt?: string;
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
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...emptyState(), ...(JSON.parse(raw) as Partial<ProgressState>) };
    // First run on v4: carry over v1 progress (the v1 key is left in place).
    const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy) return migrateLegacy(legacy);
  } catch {
    // unreadable or blocked storage
  }
  return emptyState();
}

function save(state: ProgressState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage full or blocked - progress just isn't kept
  }
}

/** Notes the first time a bird was caught in a shared picture of the window; later times keep the first date. */
export function findBird(now: Date = new Date()): void {
  const state = loadProgress();
  if (state.birdFoundAt) return;
  save({ ...state, birdFoundAt: now.toISOString() });
}

/** Clears every medal and attempt. Settings are kept. */
export function resetProgress(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    // Otherwise the old data would be carried over again on the next load.
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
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
  ids: number[] = allQuestions.map((q) => q.id)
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

// --- recording --------------------------------------------------------------

/** Call after every graded answer (spoken or typed). */
export function recordAnswer(questionId: number, level: Level): { before: Mark; after: Mark } {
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
    history: [...(prev?.history ?? []), { level, at: now }],
  };
  state.totalAttempts += 1;
  save(state);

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
  save(state);
}

// --- settings (kept separate from progress) ---------------------------------

export interface Settings {
  /** How much is shown and said after each answer: full, limited or none. */
  feedbackLevel: FeedbackLevel;
  /** Read the catechism answer aloud after the result. */
  readAnswer: boolean;
  /** How long a quiet pause lasts before the answer is checked. */
  listenWait: ListenWait;
  /** 'review' means "Edit text before submitting" is on. */
  answerStyle: AnswerStyle;
  /** After the result, count down to the next question by itself. Off: tap Next. */
  handsFree: boolean;
  /** Voice commands ("done", "skip", "restart", "end session"). */
  sayDone: boolean;
}

export type AnswerStyle = 'hands-free' | 'review';

const DEFAULT_SETTINGS: Settings = {
  feedbackLevel: DEFAULT_FEEDBACK_LEVEL,
  readAnswer: false,
  listenWait: DEFAULT_LISTEN_WAIT,
  answerStyle: 'hands-free',
  handsFree: true,
  sayDone: true,
};

export function loadSettings(): Settings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return normaliseSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(raw) });
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** Brings settings saved by older versions up to date. */
export function normaliseSettings(s: Settings): Settings {
  const out = { ...s };
  if (!FEEDBACK_LEVELS.some((f) => f.id === out.feedbackLevel)) {
    const { level, readAnswer } = migrateFeedbackLevel(out.feedbackLevel);
    out.feedbackLevel = level;
    out.readAnswer = out.readAnswer || readAnswer;
  }
  out.listenWait = normaliseListenWait(out.listenWait);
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

const allQuestions = seedQuestions as CatechismQuestion[];

export function getAllQuestions(): CatechismQuestion[] {
  return allQuestions;
}

/**
 * Returns the questions for a session: every question in the chosen set,
 * rotated to start where there's most to do - the first without a grade, or
 * failing that the first below Gold. A session is the whole set.
 *
 * `allowedIds`, when given, restricts the pool to those question ids (the
 * user's chosen question set - see lib/questionSets.ts).
 */
export function getSessionQuestions(allowedIds?: number[]): CatechismQuestion[] {
  const state = loadProgress();
  const allow = allowedIds && allowedIds.length > 0 ? new Set(allowedIds) : null;
  const pool = allow ? allQuestions.filter((q) => allow.has(q.id)) : allQuestions;
  const total = pool.length;
  if (total === 0) return [];

  const rank = (q: CatechismQuestion) => MARK_RANK[questionMark(state, q.id)];
  let start = pool.findIndex((q) => rank(q) < LEVEL_RANK.bronze);
  if (start === -1) start = pool.findIndex((q) => rank(q) < LEVEL_RANK.gold);
  if (start === -1) start = 0;

  return pool.map((_, i) => pool[(start + i) % total]);
}

export function getTotalQuestions(): number {
  return allQuestions.length;
}
