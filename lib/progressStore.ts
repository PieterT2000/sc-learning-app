/**
 * Progress lives in localStorage (sync across devices is planned in
 * docs/production-plan.md). A question shows the highest level it has been
 * answered to (see lib/scoring.ts) that is still in date: each answer's grade
 * lasts LASTS_MONTHS and then goes. A weaker later attempt doesn't take a
 * better one away, or renew it. Nothing is deleted when a grade goes, so the
 * window as it was on any day can be worked out from the attempts.
 *
 * The saved streak is only part of what the Profile tab shows: lib/profile.ts
 * also works it out from the sessions.
 */
import seedQuestions from './seed.json';
import { DEFAULT_FEEDBACK_LEVEL, migrateFeedbackLevel, type FeedbackLevel } from './feedbackLevels';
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

const STORAGE_KEY = 'catechesis-progress-v4';
const SETTINGS_KEY = 'catechesis-settings-v1';

/** How a question is marked: not tried (or its grade has gone), or the best level still in date. */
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
  /** ISO timestamp of the most recent attempt (null if not known). */
  lastAt: string | null;
  /** ISO timestamp of the first attempt; missing for data from before it was kept. */
  firstAt?: string | null;
  /** Every attempt, oldest first; missing for attempts made before it was kept. */
  history?: Attempt[];
  /** ISO times the window was cleared (clearWindow): grades earned before one don't show after it. Oldest first. */
  clears?: string[];
  /** Show the question as it was at this time (ms), not now; only on copies made by progressAt, never saved. */
  asOf?: number;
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
export function daysBetween(a: string, b: string): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((Date.parse(b) - Date.parse(a)) / msPerDay);
}

export function loadProgress(): ProgressState {
  if (typeof window === 'undefined') return emptyState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...emptyState(), ...(JSON.parse(raw) as Partial<ProgressState>) };
  } catch {
    // unreadable or blocked storage
  }
  return emptyState();
}

export function saveProgress(state: ProgressState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    // Storage full: the old attempts' word chips are most of it, so let them go and keep the medals.
    // Blocked storage (a private window) throws too, but dropping chips there would only lose them.
    const full = err instanceof DOMException && (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    if (!full) return; // progress isn't kept
    while (dropOldChips(state)) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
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

/** Empties the window to start again. Every answer is kept, and so is the best window. */
export function clearWindow(now: Date = new Date()): void {
  const state = loadProgress();
  for (const stats of Object.values(state.questions)) {
    if (markAt(stats, now.getTime()) !== 'new') stats.clears = [...(stats.clears ?? []), now.toISOString()];
  }
  saveProgress(state);
}

/** Deletes every grade and answer, and with them the best window. Settings are kept. */
export function resetProgress(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // blocked storage - nothing was kept anyway
  }
}

// --- marks ------------------------------------------------------------------

/** How many months a grade lasts from the answer that earned it. */
export const LASTS_MONTHS: Record<Exclude<Level, 'none'>, number> = { gold: 3, silver: 6, bronze: 12 };
/** Grades from before this feature was released are timed from its release, so nobody lost any overnight. */
export const CLOCKS_START = Date.parse(process.env.NEXT_PUBLIC_CLOCKS_START ?? '2027-01-01T00:00:00Z');
/** How far ahead a grade counts as about to go. */
export const GOING_SOON_DAYS = 7;

/** One graded answer and when it stops showing, in ms: its grade runs out, or the window is cleared. An answer with no grade doesn't run out. */
interface Lifetime {
  level: Level;
  at: number;
  until: number;
}

function lifetime(level: Level, at: number, clears: string[] = []): Lifetime {
  const cleared = clears.map((c) => Date.parse(c)).find((c) => c >= at) ?? Infinity;
  if (level === 'none') return { level, at, until: cleared };
  const end = new Date(Math.max(at, CLOCKS_START));
  end.setMonth(end.getMonth() + LASTS_MONTHS[level]);
  return { level, at, until: Math.min(end.getTime(), cleared) };
}

// Worked out once for each list of attempts: the replay and Jump in read every question hundreds of times.
// Progress is read afresh from storage after a clear, so a list never outlives a change to `clears`.
const lifetimesOf = new WeakMap<Attempt[], Lifetime[]>();

/** Every answer to a question, oldest first. */
function lifetimes(stats: QuestionStats): Lifetime[] {
  const history = stats.history ?? [];
  let kept = lifetimesOf.get(history);
  if (!kept) lifetimesOf.set(history, (kept = history.map((h) => lifetime(h.level, Date.parse(h.at), stats.clears))));
  // The best grade came from an attempt made before every attempt was kept.
  return kept.some((l) => l.level === stats.best) ? kept : [lifetime(stats.best, firstAnsweredAt(stats), stats.clears), ...kept];
}

/** The best grade still in date at time t (ms). With none left, a question is 'new' again, unless its latest answer got no grade. */
export function markAt(stats: QuestionStats | undefined, t: number): Mark {
  let mark: Mark = 'new';
  if (!stats) return mark;
  for (const l of lifetimes(stats)) {
    if (l.at > t) break;
    if (t < l.until) {
      if (MARK_RANK[l.level] > MARK_RANK[mark]) mark = l.level;
    } else if (mark === 'none') mark = 'new'; // an earlier miss doesn't show again once a later grade has gone
  }
  return mark;
}

export function questionMark(state: ProgressState, questionId: number): Mark {
  const stats = state.questions[questionId];
  return markAt(stats, stats?.asOf ?? Date.now());
}

/** When the grade a question shows at time t goes (ms), or null if it has none. */
export function goesAt(stats: QuestionStats | undefined, t: number = Date.now()): number | null {
  const mark = markAt(stats, t);
  if (!stats || mark === 'new' || mark === 'none') return null;
  return Math.max(...lifetimes(stats).filter((l) => l.level === mark && l.at <= t).map((l) => l.until));
}

/** The questions whose grade is lower at time `to` than at time `from`, counting only the answers given by now, and not those they cleared themselves. */
export function gradesLost(state: ProgressState, from: number, to: number): number[] {
  return Object.keys(state.questions)
    .map(Number)
    .filter((id) => {
      if (state.questions[id].clears?.some((c) => Date.parse(c) > from && Date.parse(c) <= to)) return false;
      const was = markAt(state.questions[id], from);
      return LEVEL_RANK[was as Level] > 0 && MARK_RANK[markAt(state.questions[id], to)] < MARK_RANK[was];
    });
}

/** The questions whose grade goes in the next GOING_SOON_DAYS. */
export function goingSoon(state: ProgressState, now: number = Date.now()): number[] {
  return gradesLost(state, now, now + GOING_SOON_DAYS * 24 * 60 * 60 * 1000);
}

/** The most recent attempt fell short of the grade it shows. */
export function isSlipping(state: ProgressState, questionId: number): boolean {
  const stats = state.questions[questionId];
  return !!stats && LEVEL_RANK[stats.last] < MARK_RANK[questionMark(state, questionId)];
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

/** When a question was first answered, in ms (0 if unknown). */
export function firstAnsweredAt(stats: QuestionStats): number {
  const known = [stats.history?.[0]?.at, stats.firstAt].filter((at): at is string => !!at);
  if (!known.length && stats.lastAt) known.push(stats.lastAt);
  return known.length ? Math.min(...known.map((at) => Date.parse(at))) : 0;
}

/** Every attempt's time in ms, oldest first; a question with no attempts kept counts once, at its first answer. */
export function attemptTimes(state: ProgressState): number[] {
  return Object.values(state.questions)
    .flatMap((q) => (q.history?.length ? q.history.map((h) => Date.parse(h.at)) : [firstAnsweredAt(q)]))
    .sort((a, b) => a - b);
}

/** Every moment up to `now` (ms) when the window changed: each attempt, and each grade going. A clear counts once. */
export function windowTimes(state: ProgressState, now: number = Date.now()): number[] {
  const gone = Object.values(state.questions).flatMap((q) =>
    lifetimes(q)
      .map((l) => l.until)
      .filter((t) => t <= now && MARK_RANK[markAt(q, t)] < MARK_RANK[markAt(q, t - 1)])
  );
  return [...attemptTimes(state), ...new Set(gone)].sort((a, b) => a - b);
}

const POINTS: Record<Mark, number> = { new: 0, none: 0, bronze: 1, silver: 2, gold: 3 };

/** When the window had the most points (Gold 3, Silver 2, Bronze 1), in ms: the latest time, if it did more than once. Null with no grades yet. */
export function bestWindowAt(state: ProgressState, now: number = Date.now()): number | null {
  const changes = new Map<number, number>();
  for (const q of Object.values(state.questions)) {
    let had = 0;
    const times = [...new Set(lifetimes(q).flatMap((l) => [l.at, l.until]))].filter((t) => t <= now).sort((a, b) => a - b);
    for (const t of times) {
      const points = POINTS[markAt(q, t)];
      if (points !== had) changes.set(t, (changes.get(t) ?? 0) + points - had);
      had = points;
    }
  }
  let best: number | null = null;
  let most = 1;
  let sum = 0;
  for (const [t, change] of [...changes].sort((a, b) => a[0] - b[0])) {
    sum += change;
    if (sum >= most) [best, most] = [t, sum];
  }
  return best;
}

/** Grades have disappeared since the window was at its best (not counting any they cleared). */
export function belowBest(state: ProgressState): boolean {
  const at = bestWindowAt(state);
  return at !== null && gradesLost(state, at, Date.now()).length > 0;
}

/** How long the window's replay runs: longer with more medals, from 3 to 10 seconds. */
export function replayMs(medals: number): number {
  return Math.min(10_000, 3_000 + medals * 70);
}

/**
 * Progress as it stood at time t (ms), for replaying the window's history and for its best day.
 * Questions with every attempt kept show the best level in date then;
 * older ones, with no attempts kept, show their best from their first answer.
 */
export function progressAt(state: ProgressState, t: number): ProgressState {
  const questions: Record<number, QuestionStats> = {};
  for (const [id, q] of Object.entries(state.questions)) if (firstAnsweredAt(q) <= t) questions[Number(id)] = { ...q, asOf: t };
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
    ...(prev?.clears && { clears: prev.clears }),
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

  return { before, after: questionMark(state, questionId) };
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
  /** How much is shown after each answer, and said too unless `separateFeedback` is on. */
  feedbackLevel: FeedbackLevel;
  /** Choose what is said apart from what is shown. */
  separateFeedback: boolean;
  /** What is said after each answer when `separateFeedback` is on. */
  heardLevel: FeedbackLevel;
  /** Speak, speak and edit the words before submitting ('review'), or type (the microphone is never opened). */
  answerStyle: AnswerStyle;
  /** How long a quiet pause lasts before the answer is checked. */
  listenWait: ListenWait;
  /** How long after the result the next question comes by itself. */
  nextWait: NextWait;
}

export type AnswerStyle = 'hands-free' | 'review' | 'type';

const DEFAULT_SETTINGS: Settings = {
  feedbackLevel: DEFAULT_FEEDBACK_LEVEL,
  separateFeedback: false,
  heardLevel: DEFAULT_FEEDBACK_LEVEL,
  answerStyle: 'hands-free',
  listenWait: DEFAULT_LISTEN_WAIT,
  nextWait: DEFAULT_NEXT_WAIT,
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
 * Whatever was saved, by this version or an older one, as a full set of settings. Older levels (brief, repeat,
 * full-repeat) become the level they turned into, and "hands-free" off becomes waiting for Next. Other old choices
 * (read answer back, read question aloud, voice commands, and the separate on-screen and out-loud parts) are dropped,
 * except that showing neither the graded nor the correct answer becomes None.
 */
export function normaliseSettings(saved: Record<string, unknown>): Settings {
  return {
    // The version before saved no level, but "Graded answer" and "Correct answer" both off showed only the grade.
    feedbackLevel:
      saved.feedbackLevel === undefined && saved.showMarked === false && saved.showCorrect !== true
        ? 'none'
        : migrateFeedbackLevel(saved.feedbackLevel),
    separateFeedback: saved.separateFeedback === true,
    heardLevel: migrateFeedbackLevel(saved.heardLevel),
    answerStyle: ['hands-free', 'review', 'type'].includes(saved.answerStyle as string)
      ? (saved.answerStyle as AnswerStyle)
      : DEFAULT_SETTINGS.answerStyle,
    listenWait: normaliseListenWait(saved.listenWait),
    nextWait: saved.nextWait === undefined && saved.handsFree === false ? 'never' : normaliseNextWait(saved.nextWait),
  };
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
export function getSessionQuestions(allowedIds?: number[], inOrder = false): CatechismQuestion[] {
  const state = loadProgress();
  const allow = allowedIds && allowedIds.length > 0 ? new Set(allowedIds) : null;
  const pool = allow ? allQuestions.filter((q) => allow.has(q.id)) : allQuestions;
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
  return allQuestions.length;
}
