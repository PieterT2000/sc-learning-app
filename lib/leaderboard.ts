/** What the app and the server both need to know about usernames and the leaderboard. The rules are in docs/usernames-plan.md. */

export const validUsername = (name: unknown): name is string => typeof name === 'string' && /^[A-Za-z0-9_]{3,20}$/.test(name);

/** Someone's own username, as the server gives it to their devices. */
export interface Me {
  /** Null after it was removed. */
  username: string | null;
  status: 'removed' | 'banned' | null;
  /** On the leaderboard. */
  public: boolean;
  /** When the username can next be changed, if not now. */
  renameFrom: string | null;
  publicId: string;
}

/** The profile figures other people see. */
export interface PublicFigures {
  /** Year and month, such as 2026-03. */
  joined: string | null;
  answers: number;
  tried: number;
  gold: number;
  goldAnswers: number;
  goldRun: number;
  streak: number;
  bestStreak: number;
  minutes: number;
  top: { id: number; times: number } | null;
}

export interface Score {
  /** The week the points are for (ukWeek). */
  week: string;
  points: number;
  figures: PublicFigures;
}

export interface BoardRow {
  rank: number;
  publicId: string;
  username: string;
  points: number;
  figures: PublicFigures;
}
export interface Board {
  top: BoardRow[];
  /** Your own place, if you are on the leaderboard; no rank until you have points this week. */
  me: { publicId: string; rank: number | null; points: number } | null;
}

const QUESTIONS = 107;
export const POINTS = { none: 0, bronze: 1, silver: 2, gold: 3 } as const;

const UK_DAY = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' });

/** The week a moment falls in, as the date of its Sunday. Weeks start at midnight, UK time. */
export function ukWeek(at: Date): string {
  const part = Object.fromEntries(UK_DAY.formatToParts(at).map((p) => [p.type, p.value]));
  const day = new Date(`${part.year}-${part.month}-${part.day}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - day.getUTCDay());
  return day.toISOString().slice(0, 10);
}

/** A score sent by a device, with only the fields we know, or null if it can't be true. */
export function parseScore(value: unknown): Score | null {
  const s = value as Score | null;
  const f = s?.figures;
  if (!s || !f || typeof s.week !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(s.week)) return null;
  const { answers, tried, gold, goldAnswers, goldRun, streak, bestStreak, minutes } = f;
  const whole = [s.points, answers, tried, gold, goldAnswers, goldRun, streak, bestStreak, minutes];
  if (!whole.every((n) => Number.isInteger(n) && n >= 0 && n < 10_000_000)) return null;
  if (f.joined !== null && !(typeof f.joined === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(f.joined))) return null;
  const top = f.top ? { id: f.top.id, times: f.top.times } : null;
  if (top && !(Number.isInteger(top.id) && top.id >= 1 && top.id <= QUESTIONS && Number.isInteger(top.times) && top.times >= 1 && top.times <= answers)) return null;
  const adds =
    tried <= QUESTIONS && tried <= answers && gold <= tried && gold <= goldAnswers && goldAnswers <= answers && goldRun <= goldAnswers &&
    streak <= bestStreak && bestStreak < 20_000 && s.points <= tried * POINTS.gold;
  if (!adds) return null;
  return { week: s.week, points: s.points, figures: { joined: f.joined, answers, tried, gold, goldAnswers, goldRun, streak, bestStreak, minutes, top } };
}
