/**
 * Progress lives in localStorage (Supabase sync is Phase 2 - see
 * docs/production-roadmap.md). Each grading mode is tracked separately, per
 * the design doc's mastery definition:
 *
 *   A question is mastered in a mode once it has scored MASTERY_SCORE+ in
 *   MASTERY_SESSIONS separate sessions (they needn't be consecutive). Easy,
 *   Medium and Hard are independent.
 *
 * Streak figures are recorded but not shown: the streak and badge UI is hidden
 * until it's properly designed.
 */
import seedQuestions from './seed.json';
import { DEFAULT_FEEDBACK_LEVEL, type FeedbackLevel } from './feedbackLevels';
import { ALL_SET_ID } from './questionSets';
import { DEFAULT_LISTEN_WAIT, type ListenWait } from './handsFreeConfig';
import type { Mode } from './scoring';

const STORAGE_KEY = 'catechism-voice-progress-v2';
const LEGACY_STORAGE_KEY = 'catechism-voice-progress-v1';
const SETTINGS_KEY = 'catechism-voice-settings-v1';

/** Score (0-100) at/above which an attempt counts as a pass towards mastery. */
export const MASTERY_SCORE = 90;
/** Sessions with a pass needed before a question counts as mastered in a mode. */
export const MASTERY_SESSIONS = 3;

export const MODES: readonly Mode[] = ['easy', 'medium', 'hard'];
export const MODE_NAMES: Record<Mode, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

export interface QuestionModeStats {
  attempts: number;
  /** Best score ever recorded, 0-100. */
  best: number;
  /** Most recent score, 0-100. */
  last: number;
  /** ISO timestamp of the most recent attempt (null for data carried over from v1). */
  lastAt: string | null;
  /** Ids of the sessions with a passing score, at most MASTERY_SESSIONS of them. */
  passSessions: string[];
}

export interface ProgressState {
  version: 2;
  streak: number;
  longestStreak: number;
  lastCompletedDate: string | null; // YYYY-MM-DD, local date of last finished session
  sessionsCompleted: number;
  totalAttempts: number;
  questions: Record<Mode, Record<number, QuestionModeStats>>;
}

export type MasteryStatus = 'new' | 'learning' | 'familiar' | 'mastered';

export const STATUS_LABELS: Record<MasteryStatus, string> = {
  new: 'Not tried',
  learning: 'Learning',
  familiar: 'Familiar',
  mastered: 'Mastered',
};

export const STATUS_BLURBS: Record<MasteryStatus, string> = {
  new: 'Not attempted yet',
  learning: `Tried, not yet ${MASTERY_SCORE}%+`,
  familiar: `${MASTERY_SCORE}%+ in 1–${MASTERY_SESSIONS - 1} sessions`,
  mastered: `${MASTERY_SCORE}%+ in ${MASTERY_SESSIONS} sessions`,
};

function emptyState(): ProgressState {
  return {
    version: 2,
    streak: 0,
    longestStreak: 0,
    lastCompletedDate: null,
    sessionsCompleted: 0,
    totalAttempts: 0,
    questions: { easy: {}, medium: {}, hard: {} },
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
 * v1 stored one "best" score per question with no mode. Credit it to Easy - the
 * lowest bar, so nobody is over-credited - as a single passing session.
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
    for (const [id, best] of Object.entries(legacy.bestScores ?? {})) {
      const score = Number(best) || 0;
      state.questions.easy[Number(id)] = {
        attempts: 1,
        best: score,
        last: score,
        lastAt: null,
        passSessions: score >= MASTERY_SCORE ? ['v1'] : [],
      };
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
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ProgressState>;
      const base = emptyState();
      return { ...base, ...parsed, questions: { ...base.questions, ...parsed.questions } };
    }
    // First run on v2: carry over v1 progress (the v1 key is left in place).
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

// --- status -----------------------------------------------------------------

export function getStats(
  state: ProgressState,
  mode: Mode,
  questionId: number
): QuestionModeStats | undefined {
  return state.questions[mode][questionId];
}

export function questionStatus(state: ProgressState, mode: Mode, questionId: number): MasteryStatus {
  const stats = getStats(state, mode, questionId);
  if (!stats) return 'new';
  if (stats.passSessions.length >= MASTERY_SESSIONS) return 'mastered';
  return stats.passSessions.length > 0 ? 'familiar' : 'learning';
}

/** Mastered, but the most recent attempt fell below the bar. */
export function isSlipping(state: ProgressState, mode: Mode, questionId: number): boolean {
  const stats = getStats(state, mode, questionId);
  return (
    !!stats && questionStatus(state, mode, questionId) === 'mastered' && stats.last < MASTERY_SCORE
  );
}

export function getStatusCounts(
  state: ProgressState,
  mode: Mode,
  ids: number[] = allQuestions.map((q) => q.id)
): Record<MasteryStatus, number> {
  const counts: Record<MasteryStatus, number> = { new: 0, learning: 0, familiar: 0, mastered: 0 };
  for (const id of ids) counts[questionStatus(state, mode, id)]++;
  return counts;
}

// --- recording --------------------------------------------------------------

/** One per run through a question set; mastery counts distinct sessions. */
export function newSessionId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Call after every scored answer (spoken or typed). */
export function recordAnswer(
  mode: Mode,
  questionId: number,
  scorePercent: number,
  sessionId: string
): { before: MasteryStatus; after: MasteryStatus } {
  const state = loadProgress();
  const before = questionStatus(state, mode, questionId);
  const score = Math.max(0, Math.min(100, Math.round(scorePercent)));
  const prev = getStats(state, mode, questionId);

  const passSessions = [...(prev?.passSessions ?? [])];
  if (
    score >= MASTERY_SCORE &&
    !passSessions.includes(sessionId) &&
    passSessions.length < MASTERY_SESSIONS
  ) {
    passSessions.push(sessionId);
  }

  state.questions[mode][questionId] = {
    attempts: (prev?.attempts ?? 0) + 1,
    best: Math.max(prev?.best ?? 0, score),
    last: score,
    lastAt: new Date().toISOString(),
    passSessions,
  };
  state.totalAttempts += 1;
  save(state);

  return { before, after: questionStatus(state, mode, questionId) };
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
  feedbackLevel: FeedbackLevel;
  /** id of the chosen question set (see lib/questionSets.ts). */
  questionSetId: string;
  /** Hands-free: how long a quiet pause lasts before the answer is checked. */
  listenWait: ListenWait;
  /** Hands-free, or speak and then edit the text before it is checked. */
  answerStyle: AnswerStyle;
  /** Grading mode last picked on Home. */
  studyMode: Mode;
}

export type AnswerStyle = 'hands-free' | 'review';

const DEFAULT_SETTINGS: Settings = {
  feedbackLevel: DEFAULT_FEEDBACK_LEVEL,
  questionSetId: ALL_SET_ID,
  listenWait: DEFAULT_LISTEN_WAIT,
  answerStyle: 'hands-free',
  studyMode: 'easy',
};

export function loadSettings(): Settings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(patch: Partial<Settings>): Settings {
  const next = { ...loadSettings(), ...patch };
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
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
 * rotated to start at the first one not yet mastered in this mode, so you
 * resume roughly where you left off. A session is the whole set - no cap.
 *
 * `allowedIds`, when given, restricts the pool to those question ids (the
 * user's chosen question set - see lib/questionSets.ts).
 */
export function getSessionQuestions(mode: Mode, allowedIds?: number[]): CatechismQuestion[] {
  const state = loadProgress();
  const allow = allowedIds && allowedIds.length > 0 ? new Set(allowedIds) : null;
  const pool = allow ? allQuestions.filter((q) => allow.has(q.id)) : allQuestions;
  const total = pool.length;
  if (total === 0) return [];

  const startIndex = pool.findIndex((q) => questionStatus(state, mode, q.id) !== 'mastered');
  const start = startIndex === -1 ? 0 : startIndex;

  return pool.map((_, i) => pool[(start + i) % total]);
}

export function getTotalQuestions(): number {
  return allQuestions.length;
}
