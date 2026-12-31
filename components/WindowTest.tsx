'use client';

import { CLOCKS_START, resetProgress, saveProgress, type Attempt, type ProgressState, type QuestionStats } from '@/lib/progressStore';
import type { Level } from '@/lib/levels';
import { markKnowsTheApp } from '@/lib/tips';
import { SEEN_KEY } from './WindowScreens';

/**
 * Buttons that fill in example progress, dated back from today, then open Home, to try grades running out without
 * waiting months (docs/deteriorating-window.md). Grades must be timed from their real dates for this, so run:
 *
 *   NEXT_PUBLIC_CLOCKS_START=2020-01-01 npm run dev
 */

/** This many months and days ago. */
function ago(months: number, days: number): Date {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  d.setDate(d.getDate() - days);
  return d;
}

type Answer = [Level, Date];
const MIX: Level[] = ['gold', 'silver', 'gold', 'bronze'];
/** Questions other than the ones being tried: answered ten days ago. */
const recent = (q: number): Answer[] => [[MIX[q % 4], ago(0, 10)]];

function fill(answers: (q: number) => Answer[], seen: Date) {
  const questions: Record<number, QuestionStats> = {};
  for (let q = 1; q <= 107; q++) {
    const history: Attempt[] = answers(q).map(([level, at]) => ({ level, at: at.toISOString() }));
    const last = history[history.length - 1];
    const best = (['gold', 'silver', 'bronze', 'none'] as const).find((l) => history.some((h) => h.level === l))!;
    questions[q] = { attempts: history.length, best, last: last.level, lastAt: last.at, firstAt: history[0].at, history };
  }
  const state: ProgressState = { version: 4, streak: 0, longestStreak: 0, lastCompletedDate: null, sessionsCompleted: 1, totalAttempts: 107, questions };
  localStorage.removeItem('catechesis-sessions-v1');
  // The pop-ups about grades disappearing show again; the first-time ones don't get in their way.
  localStorage.removeItem('catechesis-tips-v1');
  markKnowsTheApp();
  saveProgress(state);
  localStorage.setItem(SEEN_KEY, String(seen.getTime()));
}

const TESTS: { title: string; expect: string; run: () => void }[] = [
  {
    title: '1. Some grades have gone',
    expect: 'The window builds, then Q1–25 (top right) flash and go clear one by one. A pop-up explains. Tap the window: a second pop-up points at the trophy, and a line says 25 grades have disappeared.',
    run: () => fill((q) => (q <= 25 ? [['gold', ago(3, 2)]] : recent(q)), ago(0, 6)),
  },
  {
    title: '2. Away for a year',
    expect: 'The whole window goes clear. Tap it, then the trophy: the full window comes back.',
    run: () => fill((q) => [[MIX[q % 4], ago(13, 0)]], ago(12, 25)),
  },
  {
    title: '3. Grades go this week',
    expect: 'Nothing goes yet. Jump in offers Q40–45, 6 about to disappear. Tap the window: a line says 6 grades will disappear next week. Tap the line to pick them.',
    run: () => fill((q) => (q >= 40 && q <= 45 ? [['gold', ago(3, -4)]] : recent(q)), new Date()),
  },
  {
    title: '4. Gold, then a Bronze answer',
    expect: 'Q1–25 were Gold, then answered again at Bronze last month. The Gold goes and Bronze shows: 25 grades have disappeared.',
    run: () => fill((q) => (q <= 25 ? [['gold', ago(3, 2)], ['bronze', ago(1, 0)]] : recent(q)), ago(0, 6)),
  },
  {
    title: '5. Nothing has gone',
    expect: 'The window builds and stays full. From here, try Settings > Clear window: the window empties, and the trophy brings it back.',
    run: () => fill(recent, new Date()),
  },
  {
    title: 'New learner',
    expect: 'Deletes everything saved at this address, so the opening shows, then the first-day pop-ups.',
    run: () => {
      resetProgress();
      localStorage.removeItem('catechesis-sessions-v1');
      localStorage.removeItem(SEEN_KEY);
      localStorage.removeItem('catechesis-tips-v1');
    },
  },
];

export default function WindowTest() {
  return (
    <main className="mx-auto max-w-[520px] px-6 py-8 text-ink">
      <h1 className="text-2xl font-semibold">Window test</h1>
      <p className="mt-2 text-sm text-muted">
        Each button replaces the progress saved at this address with examples, then opens Home. Come back to /dev/window for the next one.
      </p>
      {CLOCKS_START > ago(13, 0).getTime() && (
        <p className="mt-3 text-sm font-semibold text-red-700">Grades won&rsquo;t go: start the server with NEXT_PUBLIC_CLOCKS_START=2020-01-01.</p>
      )}
      {TESTS.map((t) => (
        <button
          key={t.title}
          onClick={() => {
            t.run();
            location.href = '/'; // a full load, as when the app is opened
          }}
          className="mt-3 block w-full cursor-pointer rounded-xl border border-line bg-card p-4 text-left"
        >
          <span className="block font-semibold">{t.title}</span>
          <span className="mt-1 block text-sm text-muted">{t.expect}</span>
        </button>
      ))}
    </main>
  );
}
