/**
 * The figures on the Profile tab (components/ProfileTab.tsx), worked out from the progress and sessions on this device.
 * What each one means is in docs/usernames-plan.md.
 */
import { daysBetween, firstAnsweredAt, todayKey, type ProgressState } from './progressStore';
import type { SessionRecord } from './sessionStore';

export interface ProfileFigures {
  /** When the first answer was given, in ms; null if there is none or its date isn't known. */
  joined: number | null;
  answers: number;
  tried: number;
  goldAnswers: number;
  /** Most Gold answers in a row, across all questions. */
  goldRun: number;
  /** Days in a row with a finished session, up to today or yesterday. */
  streak: number;
  bestStreak: number;
  practisedMs: number;
  /** The question answered most often; the earliest in the catechism if several tie. */
  top: { id: number; times: number } | null;
}

/** The longest gap between two events that counts as practice, so an app left open overnight doesn't add hours. */
const MAX_GAP_MS = 5 * 60_000;

function practisedMs(s: SessionRecord): number {
  const times = [s.startedAt, s.endedAt, ...s.runs.flatMap((r) => [r.startedAt, r.endedAt, ...r.events.map((e) => e.at)])]
    .filter((t): t is string => !!t)
    .map((t) => Date.parse(t))
    .sort((a, b) => a - b);
  return times.slice(1).reduce((sum, t, i) => sum + Math.min(t - times[i], MAX_GAP_MS), 0);
}

function streaks(progress: ProgressState, sessions: SessionRecord[], now: Date): { streak: number; bestStreak: number } {
  const finished = sessions.flatMap((s) => s.runs).filter((r) => r.completed && r.endedAt);
  const days = [...new Set(finished.map((r) => todayKey(new Date(r.endedAt!))))].sort();
  let run = 0;
  let best = 0;
  days.forEach((d, i) => {
    run = i > 0 && daysBetween(days[i - 1], d) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  const current = (last: string | null | undefined, length: number) => (last && daysBetween(last, todayKey(now)) <= 1 ? length : 0);
  // The saved streak can be too short (after two devices sync) but never too long, and it goes back to before
  // sessions were kept, so the longer of the two is the nearer to the truth.
  const streak = Math.max(current(days[days.length - 1], run), current(progress.lastCompletedDate, progress.streak));
  return { streak, bestStreak: Math.max(best, streak, progress.longestStreak) };
}

export function profileFigures(progress: ProgressState, sessions: SessionRecord[], now: Date = new Date()): ProfileFigures {
  const questions = Object.entries(progress.questions).map(([id, q]) => ({ id: Number(id), ...q }));

  // firstAt can be from before attempts were kept, so earlier than the first one kept.
  const firsts = questions.flatMap((q) => [firstAnsweredAt(q), q.firstAt ? Date.parse(q.firstAt) : 0]).filter((t) => t > 0);

  let run = 0;
  let goldRun = 0;
  for (const h of questions.flatMap((q) => q.history ?? []).sort((a, b) => a.at.localeCompare(b.at))) {
    run = h.level === 'gold' ? run + 1 : 0;
    goldRun = Math.max(goldRun, run);
  }
  // A question at Gold had at least one Gold answer, even if it was given before attempts were kept.
  const goldAnswers = questions.reduce(
    (n, q) => n + Math.max(q.history?.filter((h) => h.level === 'gold').length ?? 0, q.best === 'gold' ? 1 : 0),
    0
  );

  const top = questions.reduce<ProfileFigures['top']>((t, q) => (q.attempts > (t?.times ?? 0) ? { id: q.id, times: q.attempts } : t), null);

  return {
    joined: firsts.length ? firsts.reduce((a, b) => Math.min(a, b)) : null,
    answers: questions.reduce((n, q) => n + q.attempts, 0),
    tried: questions.length,
    goldAnswers,
    goldRun: Math.max(goldRun, goldAnswers ? 1 : 0),
    ...streaks(progress, sessions, now),
    practisedMs: sessions.reduce((n, s) => n + practisedMs(s), 0),
    top,
  };
}
