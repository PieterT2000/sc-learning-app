/**
 * Checks for progress tracking (progressStore.ts): question marks, streak
 * recording and the v1 migration. Run with:
 *
 *   npm run test:progress
 */
import {
  getMarkCounts,
  findBird,
  getSessionQuestions,
  isSlipping,
  loadProgress,
  loadSettings,
  lowestMedal,
  questionMark,
  recordAnswer,
  recordSessionComplete,
} from './progressStore';
import { nextSession } from './questionSets';

// progressStore only touches window.localStorage, so a Map stands in for it.
const store = new Map<string, string>();
(globalThis as unknown as { window: unknown }).window = {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  },
};

let failures = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) {
    console.log(`  ok   ${name}`);
  } else {
    failures++;
    console.log(`  FAIL ${name}`);
    if (detail !== undefined) console.log('       ', JSON.stringify(detail));
  }
}

const mark = (id: number) => questionMark(loadProgress(), id);

console.log('marks');
{
  store.clear();
  const first = recordAnswer(1, 'bronze');
  check('a first answer takes its level', first.before === 'new' && first.after === 'bronze', first);
  recordAnswer(1, 'gold');
  check('a better answer raises the mark', mark(1) === 'gold');
  const q1 = loadProgress().questions[1];
  check('each attempt is kept in order', q1.history?.map((h) => h.level).join() === 'bronze,gold', q1);
  check('the first attempt date is kept', !!q1.firstAt && q1.firstAt <= (q1.lastAt ?? ''), q1);
  const worse = recordAnswer(1, 'silver');
  check('a weaker answer keeps the best mark', worse.after === 'gold' && mark(1) === 'gold', worse);
  check('...but is flagged', isSlipping(loadProgress(), 1));
  recordAnswer(2, 'none');
  check('never passed -> no grade', mark(2) === 'none');
  const counts = getMarkCounts(loadProgress());
  check('counts add up to 107', counts.gold === 1 && counts.none === 1 && counts.new === 105, counts);
  check('a session starts at the first not yet passed', getSessionQuestions([1, 2, 3])[0].id === 2);
  recordAnswer(2, 'bronze');
  recordAnswer(3, 'silver');
  check('all passed -> starts at the first below gold', getSessionQuestions([1, 2, 3])[0].id === 2);
  check('the window shows the lowest medal', lowestMedal(loadProgress(), [1, 2, 3]) === 'bronze');
  check('...only once every question has one', lowestMedal(loadProgress(), [1, 2, 3, 4]) === null);
  recordAnswer(4, 'none');
  check('...and no grade is not a medal', lowestMedal(loadProgress(), [1, 4]) === null);
}

console.log('sessions');
{
  store.clear();
  recordSessionComplete(new Date(2026, 0, 1, 9));
  recordSessionComplete(new Date(2026, 0, 1, 20));
  recordSessionComplete(new Date(2026, 0, 2, 9));
  const s = loadProgress();
  check('two sessions in a day are one streak day', s.streak === 2 && s.sessionsCompleted === 3, s);
  recordSessionComplete(new Date(2026, 0, 9, 9));
  const lapsed = loadProgress();
  check('a missed day restarts the streak but keeps the longest', lapsed.streak === 1 && lapsed.longestStreak === 2, lapsed);
}

console.log('v1 migration');
{
  store.clear();
  const v1 = JSON.stringify({ streak: 4, lastCompletedDate: '2026-01-01', bestScores: { 1: 100, 2: 89 } });
  store.set('catechism-voice-progress-v1', v1);
  check('a v1 score of 90+ is Bronze', mark(1) === 'bronze');
  check('a lower v1 score has no grade', mark(2) === 'none');
  check('streak carries over', loadProgress().streak === 4 && loadProgress().longestStreak === 4);
  recordAnswer(1, 'gold');
  check('a migrated question can move up', mark(1) === 'gold' && mark(2) === 'none');
  check('the v1 data is left in place', store.get('catechism-voice-progress-v1') === v1);
}

console.log('settings migration');
{
  store.clear();
  store.set('catechism-voice-settings-v1', JSON.stringify({ feedbackLevel: 'full-repeat', listenWait: '3' }));
  const s = loadSettings();
  check('Full + answer becomes Full, read answer back', s.feedbackLevel === 'full' && s.readAnswer, s);
  check('a 3 second wait stays 3 seconds', s.listenWait === '3', s);
  store.set('catechism-voice-settings-v1', JSON.stringify({ listenWait: '1.5' }));
  check('a 1.5 second wait rounds to 2 seconds', loadSettings().listenWait === '2');
  store.set('catechism-voice-settings-v1', JSON.stringify({ listenWait: 'forever' }));
  check('no limit stays no limit', loadSettings().listenWait === 'forever');
  store.set('catechism-voice-settings-v1', JSON.stringify({ feedbackLevel: 'brief' }));
  check('Brief becomes Limited', loadSettings().feedbackLevel === 'limited');
  store.set('catechism-voice-settings-v1', JSON.stringify({ feedbackLevel: 'repeat', listenWait: 'bogus' }));
  const r = loadSettings();
  check('Say answer becomes Limited, read answer back', r.feedbackLevel === 'limited' && r.readAnswer, r);
  check('an unknown wait falls back to 10 seconds', r.listenWait === '10', r);
  store.set('catechism-voice-settings-v1', JSON.stringify({ feedbackLevel: 'nonsense', readAnswer: true }));
  const u = loadSettings();
  check('an unknown level falls back to Full and keeps read answer back', u.feedbackLevel === 'full' && u.readAnswer, u);
}

console.log('\nthe bird');
{
  check('no bird before one is caught', loadProgress().birdFoundAt === undefined);
  findBird(new Date('2026-12-18T10:00:00Z'));
  findBird(new Date('2026-12-19T10:00:00Z'));
  check('the first catch is kept', loadProgress().birdFoundAt === '2026-12-18T10:00:00.000Z', loadProgress().birdFoundAt);
  recordAnswer(1, 'gold');
  check('answering keeps the bird', !!loadProgress().birdFoundAt);
}

console.log('\nnext session (questionSets.ts)');
{
  const next = (title: string, ids: number[], want: unknown, name: string) => {
    const got = nextSession(title, ids);
    check(name, JSON.stringify(got) === JSON.stringify(want), got);
  };
  next('Question 5', [5], { title: 'Question 6', ids: [6] }, 'one question leads to the next');
  next('Question 107', [107], null, 'nothing after the last question');
  next('God', [3, 7], { title: 'The Fall', ids: [13, 14, 15, 16, 17, 18, 19] }, 'a category leads to the next, even after a retry');
  next('Salvation', [20, 21, 22], { title: "Christ's work in salvation", ids: [23, 24, 25, 26, 27, 28] }, 'a repeated label picks the section');
  next('Salvation', [25], { title: 'Benefits of Salvation', ids: [32, 33, 34, 35, 36, 37, 38] }, 'a repeated label picks the category');
  next('Prayer', [100], null, 'nothing after the last category');
  next('3 questions', [4, 9, 2], { title: 'Questions 10–12', ids: [10, 11, 12] }, 'loose questions lead to as many after them');
  next('3 questions', [104, 105, 2], { title: 'Questions 106–107', ids: [106, 107] }, 'stopping at the end of the catechism');
}

console.log(failures === 0 ? '\nall progress checks passed' : `\n${failures} progress check(s) FAILED`);
process.exit(failures === 0 ? 0 : 1);

