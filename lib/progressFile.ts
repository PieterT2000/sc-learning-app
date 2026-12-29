/**
 * Exporting progress to a file and importing it back (Settings > Export or import progress). The file holds
 * progress (progressStore.ts) and session history (sessionStore.ts), the same things Reset progress clears.
 * Importing either replaces what is on the device or merges the two.
 */
import { loadProgress, saveProgress, type Attempt, type ProgressState, type QuestionStats } from './progressStore';
import { loadSessions, saveSessions, type SessionRecord } from './sessionStore';
import { LEVEL_RANK } from './levels';
import { catechism, type CatechismId } from './catechism';

export interface ProgressFile {
  exportedAt: string;
  /** Which catechism it holds; missing in files from before the Larger Catechism, which are the Shorter's. */
  catechism?: CatechismId;
  progress: ProgressState;
  sessions: SessionRecord[];
}

export function exportProgress(now = new Date()): ProgressFile {
  return { exportedAt: now.toISOString(), catechism, progress: loadProgress(), sessions: loadSessions() };
}

/** Reads an exported file's text; throws with a message fit to show if it isn't one. */
export function parseProgressFile(text: string): ProgressFile {
  let f: Partial<ProgressFile>;
  try {
    f = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a progress export.");
  }
  if (!f?.progress || typeof f.progress.questions !== 'object' || !Array.isArray(f.sessions)) {
    throw new Error("That file isn't a progress export.");
  }
  if (f.progress.version !== 4) throw new Error('That file is from a different version of the app.');
  if ((f.catechism ?? 'shorter') !== catechism)
    throw new Error(`That file is for the ${f.catechism === 'larger' ? 'Larger' : 'Shorter'} Catechism. Swipe to it on Home and import it there.`);
  return f as ProgressFile;
}

export function importProgress(file: ProgressFile, mode: 'replace' | 'merge'): void {
  if (mode === 'replace') {
    saveProgress(file.progress);
    saveSessions(file.sessions);
  } else {
    saveProgress(mergeProgress(loadProgress(), file.progress));
    saveSessions(mergeSessions(loadSessions(), file.sessions));
  }
}

const later = (a: string | null | undefined, b: string | null | undefined) => ((a ?? '') >= (b ?? '') ? a : b);
const earlier = (a: string | null | undefined, b: string | null | undefined) => (!a ? b : !b ? a : a <= b ? a : b);

function mergeQuestion(a: QuestionStats, b: QuestionStats): QuestionStats {
  // The same attempt in both files (the two came from one device) is kept once.
  const byKey = new Map<string, Attempt>();
  for (const h of [...(a.history ?? []), ...(b.history ?? [])]) {
    const key = `${h.at}|${h.level}`;
    // One copy may have had its word chips dropped to save room.
    if (h.chips || !byKey.has(key)) byKey.set(key, h);
  }
  const history = [...byKey.values()].sort((x, y) => x.at.localeCompare(y.at));
  // Attempts from before history was kept can't be matched up, so the larger count of them is taken.
  const unkept = Math.max(a.attempts - (a.history?.length ?? 0), b.attempts - (b.history?.length ?? 0), 0);
  const newer = later(a.lastAt, b.lastAt) === a.lastAt ? a : b;
  return {
    attempts: unkept + history.length,
    best: LEVEL_RANK[a.best] >= LEVEL_RANK[b.best] ? a.best : b.best,
    last: newer.last,
    lastAt: newer.lastAt,
    firstAt: earlier(a.firstAt ?? a.lastAt, b.firstAt ?? b.lastAt) ?? null,
    ...(history.length && { history }),
  };
}

export function mergeProgress(a: ProgressState, b: ProgressState): ProgressState {
  const questions: Record<number, QuestionStats> = { ...a.questions };
  for (const [id, q] of Object.entries(b.questions)) {
    const mine = questions[Number(id)];
    questions[Number(id)] = mine ? mergeQuestion(mine, q) : q;
  }
  // ponytail: the streak is taken from whichever file finished a session last, not rebuilt day by day.
  const newer = later(a.lastCompletedDate, b.lastCompletedDate) === a.lastCompletedDate ? a : b;
  return {
    version: 4,
    streak: newer.streak,
    longestStreak: Math.max(a.longestStreak, b.longestStreak),
    lastCompletedDate: newer.lastCompletedDate,
    sessionsCompleted: Math.max(a.sessionsCompleted, b.sessionsCompleted),
    totalAttempts: Object.values(questions).reduce((n, q) => n + q.attempts, 0),
    questions,
  };
}

/** Sessions are matched by id (their start time); where both have one, the one with more in it is kept. */
export function mergeSessions(a: SessionRecord[], b: SessionRecord[]): SessionRecord[] {
  // A finished one counts for more than the same one unfinished.
  const size = (s: SessionRecord) => s.runs.reduce((n, r) => n + r.events.length + 1 + (r.endedAt ? 0.1 : 0), s.endedAt ? 0.1 : 0);
  const byId = new Map(a.map((s) => [s.id, s]));
  for (const s of b) {
    const mine = byId.get(s.id);
    if (!mine || size(s) > size(mine)) byId.set(s.id, s);
  }
  return [...byId.values()].sort((x, y) => x.startedAt.localeCompare(y.startedAt));
}
