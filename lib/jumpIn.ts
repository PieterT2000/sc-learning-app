/**
 * What Home's Jump in button starts. It looks at what has been answered and at the last session,
 * and picks a run of questions in catechism order, so the button can say what it will do
 * ("Jump in · Q12–17") and why ("2 new · 4 to strengthen").
 *
 * In order, the first that applies:
 *
 *  1. An empty window (nothing answered yet, or it was cleared, or every grade has gone): the first SESSION_SIZE questions (Q1–6).
 *  2. The last session was left unfinished, in the last few days: the questions it never reached.
 *  3. Otherwise the run of SESSION_SIZE questions that need the most work. Each question scores
 *     for what it needs (see NEED): a question never tried, one with no grade or only Bronze,
 *     one that slipped from its best grade, one not practised for a while. Grades about to go
 *     (progressStore.ts) come before anything else, then weak questions, which come
 *     before new ones: that is why a new question scores less than a Bronze one. A question practised
 *     in the last few hours scores little, so finishing a session doesn't send you straight back
 *     over it. New questions only count up to one session past the furthest one answered, so
 *     someone on Q10 isn't sent to Q100. Ties go to the run nearest after the question practised last,
 *     and a run that starts or ends on questions that need nothing is trimmed.
 *  4. Everything Gold and recent: the run practised longest ago, to keep it fresh.
 *
 * The numbers below are the ones to change to tune it. Self-test: `npm run test:jumpin`.
 */
import { LEVEL_RANK, type Level } from './levels';
import { QUESTION_SETS } from './questionSets';
import { GOING_SOON_DAYS, markAt, type ProgressState } from './progressStore';
import { unreached, type SessionRecord } from './sessionStore';

/** How many questions a recommended session covers. */
export const SESSION_SIZE = 6;
/** The shortest session worth recommending, once questions needing nothing are trimmed from its ends. */
export const MIN_SESSION = 3;
/** An unfinished session is picked up only if it was left this recently. */
export const RESUME_WITHIN_DAYS = 3;
/** A question not practised for this long needs a refresh, even at Gold. */
export const STALE_AFTER_DAYS = 14;
/** A question practised more recently than this needs little more for now. */
export const JUST_PRACTISED_HOURS = 12;
/** What a question needs, by the grade it shows ('new': never answered, or its grade has gone). */
export const NEED: Record<'new' | Level, number> = { new: 1.5, none: 4, bronze: 3, silver: 1.5, gold: 0 };
/** Added when the latest answer fell short of the best one. */
export const SLIPPING_EXTRA = 1;
/** Added for a graded question not practised for STALE_AFTER_DAYS. */
export const STALE_EXTRA = 1;
/** Added for a grade that goes in the next GOING_SOON_DAYS: more than a whole run of anything else scores. */
export const GOING_EXTRA = 40;
/** What a question just practised needs, as a share of the above. */
export const JUST_PRACTISED_SHARE = 0.25;

const TOTAL = QUESTION_SETS[0].to;
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

export type JumpInKind = 'start' | 'resume' | 'practise' | 'refresh';

export interface JumpIn {
  kind: JumpInKind;
  /** The questions to run, in order. */
  ids: number[];
  /** The session's title: an area's own name if the questions are exactly an area, else "Questions 12–17". */
  title: string;
  /** For the button: "Q12–17". */
  range: string;
  /** One short line on why: "5 new · 4 to strengthen". */
  reason: string;
}

/** "Q12–17"; separate runs are "Q12–14, 20", and many of them "6 questions from Q12". */
export function rangeLabel(ids: number[]): string {
  const sorted = [...new Set(ids)].sort((a, b) => a - b);
  if (!sorted.length) return '';
  const runs: Array<[number, number]> = [];
  for (const id of sorted) {
    const last = runs[runs.length - 1];
    if (last && id === last[1] + 1) last[1] = id;
    else runs.push([id, id]);
  }
  if (runs.length > 2) return `${sorted.length} questions from Q${sorted[0]}`;
  const part = ([a, b]: [number, number]) => (a === b ? `${a}` : `${a}–${b}`);
  return `Q${runs.map(part).join(', ')}`;
}

/** An area's own name if the questions are exactly that area (so Next carries on to the next one), else a range. */
export function titleFor(ids: number[]): string {
  const sorted = [...new Set(ids)].sort((a, b) => a - b);
  const [from, to] = [sorted[0], sorted[sorted.length - 1]];
  const area = QUESTION_SETS.find((s) => s.level > 0 && s.from === from && s.to === to && to - from + 1 === sorted.length);
  if (area) return area.label;
  return sorted.length === 1 ? `Question ${from}` : `Questions ${from}–${to}`;
}

const made = (kind: JumpInKind, ids: number[], reason: string): JumpIn => ({ kind, ids, title: titleFor(ids), range: rangeLabel(ids), reason });

type Need = { score: number; tag: 'new' | 'strengthen' | 'refresh' | 'going' | 'none' };

function needOf(state: ProgressState, id: number, frontier: number, now: number): Need {
  const stats = state.questions[id];
  if (!stats) return id <= frontier + SESSION_SIZE ? { score: NEED.new, tag: 'new' } : { score: 0, tag: 'none' };
  const mark = markAt(stats, now);
  if (mark === 'new') return { score: NEED.new, tag: 'refresh' }; // learned once, and its grade has gone
  let score = NEED[mark];
  if (LEVEL_RANK[stats.last] < LEVEL_RANK[mark]) score += SLIPPING_EXTRA;
  const age = stats.lastAt ? now - Date.parse(stats.lastAt) : null;
  if (age !== null && age < JUST_PRACTISED_HOURS * HOUR) return { score: score * JUST_PRACTISED_SHARE, tag: score ? 'strengthen' : 'none' };
  if (mark !== 'none' && markAt(stats, now + GOING_SOON_DAYS * DAY) !== mark) return { score: score + GOING_EXTRA, tag: 'going' };
  if (age !== null && age > STALE_AFTER_DAYS * DAY && mark !== 'none') {
    return { score: score + STALE_EXTRA, tag: mark === 'gold' ? 'refresh' : 'strengthen' };
  }
  return { score, tag: score ? 'strengthen' : 'none' };
}

/** The questions the last session was set and never reached, if it was left unfinished a short while ago. */
function resumable(sessions: SessionRecord[], now: number): number[] | null {
  const last = sessions[sessions.length - 1];
  const run = last?.runs[last.runs.length - 1];
  if (!last || !run || run.completed) return null;
  if (now - Date.parse(last.endedAt ?? run.endedAt ?? last.startedAt) > RESUME_WITHIN_DAYS * DAY) return null;
  // Nothing answered: nothing is being picked up, so the usual rules decide.
  if (!run.events.some((e) => e.kind === 'answer')) return null;
  const left = unreached(run);
  return left.length ? left.slice(0, SESSION_SIZE) : null;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function describe(needs: Need[]): string {
  const count = (tag: Need['tag']) => needs.filter((n) => n.tag === tag).length;
  const parts = [
    count('going') ? `${count('going')} about to disappear` : '',
    count('new') ? `${count('new')} new` : '',
    count('strengthen') ? `${count('strengthen')} to strengthen` : '',
    count('refresh') ? `${count('refresh')} to refresh` : '',
  ].filter(Boolean);
  return parts.join(' · ') || plural(needs.length, 'question', 'questions');
}

export function recommendJumpIn(state: ProgressState, sessions: SessionRecord[], date: Date = new Date()): JumpIn {
  const now = date.getTime();
  const tried = Object.entries(state.questions).map(([id, s]) => ({ id: Number(id), at: s.lastAt ? Date.parse(s.lastAt) : 0 }));

  // 1. An empty window.
  if (Object.values(state.questions).every((s) => markAt(s, now) === 'new')) {
    return made('start', Array.from({ length: SESSION_SIZE }, (_, i) => i + 1), 'Start at the beginning');
  }

  // 2. An unfinished session.
  const left = resumable(sessions, now);
  if (left) return made('resume', left, 'Pick up where you left off');

  // 3. The run that needs the most work.
  const frontier = Math.max(...tried.map((t) => t.id));
  const needs = Array.from({ length: TOTAL }, (_, i) => needOf(state, i + 1, frontier, now));
  const size = Math.min(SESSION_SIZE, TOTAL);
  // Where the last practice left off, so equal runs are taken from there on.
  const latest = tried.reduce((a, b) => (b.at > a.at ? b : a));
  const preferred = Math.min(TOTAL - size + 1, latest.id + 1);
  let best = -1;
  let bestSum = 0;
  for (let start = 1; start <= TOTAL - size + 1; start++) {
    let sum = 0;
    for (let i = start; i < start + size; i++) sum += needs[i - 1].score;
    const better = sum > bestSum + 1e-9 || (Math.abs(sum - bestSum) < 1e-9 && best !== -1 && Math.abs(start - preferred) < Math.abs(best - preferred));
    if (better) [best, bestSum] = [start, sum];
  }
  if (best !== -1 && bestSum > 0) {
    let from = best;
    let to = best + size - 1;
    while (to - from + 1 > MIN_SESSION && needs[from - 1].score === 0) from++;
    while (to - from + 1 > MIN_SESSION && needs[to - 1].score === 0) to--;
    return made('practise', Array.from({ length: to - from + 1 }, (_, i) => from + i), describe(needs.slice(from - 1, to)));
  }

  // 4. All Gold and recent: whichever run was practised longest ago.
  const oldest = (id: number) => state.questions[id]?.lastAt ? Date.parse(state.questions[id].lastAt!) : 0;
  let from = 1;
  let lowest = Infinity;
  for (let start = 1; start <= TOTAL - size + 1; start++) {
    let sum = 0;
    for (let i = start; i < start + size; i++) sum += oldest(i);
    if (sum < lowest) [from, lowest] = [start, sum];
  }
  return made('refresh', Array.from({ length: size }, (_, i) => from + i), 'All Gold: keep the oldest fresh');
}

/** What the Android app's Jump in widget says from `from` (a time in ms) until the next entry. */
export interface JumpInEntry {
  from: number;
  range: string;
  reason: string;
}

// ponytail: the recommendation is worked out every 3 hours for 45 days ahead, and the last one stays after that.
const AHEAD_STEP = 3 * HOUR;
const AHEAD_STEPS = (45 * DAY) / AHEAD_STEP;

/**
 * The recommendation changes with time alone (an unfinished session goes stale, a question is due again),
 * and a widget can't run this code. So it is given each change in advance.
 */
export function jumpInAhead(state: ProgressState, sessions: SessionRecord[], date: Date = new Date()): JumpInEntry[] {
  const entries: JumpInEntry[] = [];
  for (let i = 0; i <= AHEAD_STEPS; i++) {
    const from = date.getTime() + i * AHEAD_STEP;
    const { range, reason } = recommendJumpIn(state, sessions, new Date(from));
    const last = entries[entries.length - 1];
    if (last?.range !== range || last.reason !== reason) entries.push({ from, range, reason });
  }
  return entries;
}
