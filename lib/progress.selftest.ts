/**
 * Checks for progress tracking (progressStore.ts): question marks, streak
 * recording and the v1 migration. Run with:
 *
 *   npm run test:progress
 */
import {
  belowBest,
  clearWindow,
  resetProgress,
  getMarkCounts,
  getSessionQuestions,
  isSlipping,
  loadProgress,
  loadSettings,
  lowestMedal,
  attemptTimes,
  bestWindowAt,
  CLOCKS_START,
  goesAt,
  goingSoon,
  gradesLost,
  windowTimes,
  dropOldChips,
  progressAt,
  replayMs,
  questionMark,
  recordAnswer,
  recordSessionComplete,
  type Attempt,
  type ProgressState,
  type Settings,
} from './progressStore';
import { resultUtterances, spokenParts } from './resultSpeech';
import { gradeAnswer } from './scoring';
import { pageInUrl } from './pageUrl';
import { profileFigures } from './profile';
import { nextSession, setsCovering } from './questionSets';
import { exportProgress, importProgress, parseProgressFile } from './progressFile';
import { activeSessionId, beginRun, beginSession, endRun, endSession, lastAnswers, loadSessions, logEvent, unreached } from './sessionStore';

// progressStore only touches window.localStorage, so a Map stands in for it.
const store = new Map<string, string>();
(globalThis as unknown as { window: unknown }).window = {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    removeItem: (k: string) => void store.delete(k),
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

console.log('attempts and replay');
{
  store.clear();
  recordAnswer(1, 'bronze', [{ op: 0, word: "Man's" }, { op: -1, word: 'chief' }]);
  const h = loadProgress().questions[1].history!;
  check('an attempt keeps its time and chips', !!Date.parse(h[0].at) && JSON.stringify(h[0].chips) === '[[0,"Man\'s"],[-1,"chief"]]', h);
  const s = loadProgress();
  s.questions[1].history = [
    { level: 'bronze', at: '2026-01-01T00:00:00Z' },
    { level: 'gold', at: '2026-02-01T00:00:00Z' },
    { level: 'silver', at: '2026-03-01T00:00:00Z' },
  ];
  s.questions[2] = { attempts: 1, best: 'silver', last: 'silver', lastAt: '2026-01-15T00:00:00Z' };
  const at = (d: string, id: number) => questionMark(progressAt(s, Date.parse(d)), id);
  check('before any attempt nothing shows', Object.keys(progressAt(s, Date.parse('2025-12-31')).questions).length === 0);
  check('the replay shows the level reached by then', at('2026-01-20', 1) === 'bronze' && at('2026-01-20', 2) === 'silver');
  check('attempts replay in date order', attemptTimes(s).join() === ['2026-01-01', '2026-01-15', '2026-02-01', '2026-03-01'].map((d) => Date.parse(d + 'T00:00:00Z')).join(), attemptTimes(s));
  check('a replay lasts 3 to 10 seconds', replayMs(0) === 3000 && replayMs(50) > 3000 && replayMs(50) < 10000 && replayMs(107) === 10000);
  check('...and keeps the best after a weaker attempt', at('2026-03-02', 1) === 'gold');

  // Storage full: the older half of the attempts lose their chips, the medals stay.
  s.questions[1].history!.forEach((h) => (h.chips = [[0, 'word']]));
  s.questions[2].history = [{ level: 'silver', at: '2026-01-10T00:00:00Z', chips: [[0, 'word']] }];
  const chipsLeft = () => [1, 2].map((id) => s.questions[id].history!.map((h) => (h.chips ? 1 : 0)).join('')).join(' ');
  check('when storage fills, the oldest half of all chips go, across questions', dropOldChips(s) && chipsLeft() === '011 0' && s.questions[1].best === 'bronze', chipsLeft());
  check('...then the next oldest', dropOldChips(s) && chipsLeft() === '001 0', chipsLeft());
  check('...until none are left', dropOldChips(s) && !dropOldChips(s) && chipsLeft() === '000 0', chipsLeft());
  delete s.questions[2].history;
}

console.log('grades running out');
{
  const T = (d: string) => new Date(`${d}T12:00:00`).getTime();
  const state = (...questions: Array<Array<[Attempt['level'], string]>>): ProgressState => {
    const s = loadProgress();
    s.questions = {};
    questions.forEach((answers, i) => {
      const history = answers.map(([level, d]) => ({ level, at: new Date(T(d)).toISOString() }));
      const best = (['gold', 'silver', 'bronze', 'none'] as const).find((l) => history.some((h) => h.level === l))!;
      const last = history[history.length - 1];
      s.questions[i + 1] = { attempts: history.length, best, last: last.level, lastAt: last.at, firstAt: history[0].at, history };
    });
    return s;
  };
  const on = (s: ProgressState, d: string, id = 1) => questionMark(progressAt(s, T(d)), id);

  const each = state([['gold', '2028-01-10']], [['silver', '2028-01-10']], [['bronze', '2028-01-10']]);
  check('Gold lasts 3 months, then goes completely', on(each, '2028-04-09') === 'gold' && on(each, '2028-04-11') === 'new');
  check('Silver lasts 6', on(each, '2028-07-09', 2) === 'silver' && on(each, '2028-07-11', 2) === 'new');
  check('Bronze lasts 12', on(each, '2029-01-09', 3) === 'bronze' && on(each, '2029-01-11', 3) === 'new');

  const worse = state([['gold', '2028-01-10'], ['bronze', '2028-02-10']]);
  check('a worse answer keeps Gold on its old clock', on(worse, '2028-04-09') === 'gold');
  check('...then shows until its own time is up', on(worse, '2028-04-11') === 'bronze' && on(worse, '2029-02-11') === 'new');
  check('another Gold renews it', on(state([['gold', '2028-01-10'], ['gold', '2028-03-10']]), '2028-06-09') === 'gold');
  check('a miss after a Gold shows once the Gold goes', on(state([['gold', '2028-01-10'], ['none', '2028-02-10']]), '2028-04-11') === 'none');
  check('a miss before it does not', on(state([['none', '2028-01-01'], ['gold', '2028-01-10']]), '2028-04-11') === 'new');
  check('a miss alone never goes', on(state([['none', '2028-01-01']]), '2035-01-01') === 'none');

  const old = state([['gold', '2026-05-01']]);
  const start = new Date(CLOCKS_START);
  start.setMonth(start.getMonth() + 3);
  check('a grade from before the release is timed from the release', goesAt(old.questions[1], CLOCKS_START) === start.getTime());
  const undated = state([['bronze', '2028-01-10']]);
  undated.questions[1] = { ...undated.questions[1], best: 'gold', firstAt: '2026-01-01T00:00:00Z' };
  check('so is one from before every attempt was kept', goesAt(undated.questions[1], CLOCKS_START) === start.getTime() && on(undated, '2028-02-01') === 'bronze');

  check('grades about to go are found a week ahead', goingSoon(each, T('2028-04-05')).join() === '1' && goingSoon(each, T('2028-04-01')).length === 0);
  check('grades lost between two dates', gradesLost(each, T('2028-04-01'), T('2028-08-01')).join() === '1,2' && gradesLost(worse, T('2028-04-01'), T('2028-05-01')).join() === '1');
  check('nothing is lost by answering', gradesLost(worse, T('2028-01-01'), T('2028-03-01')).length === 0);

  const times = windowTimes(each, T('2028-08-01'));
  check('the replay stops at each loss', times.length === 5 && times[3] === goesAt(each.questions[1], T('2028-02-01')), times);

  const best = state([['gold', '2028-01-10']], [['gold', '2028-02-10']], [['bronze', '2028-06-10']]);
  check('the best window is the day with the most points', bestWindowAt(best, T('2028-12-01')) === T('2028-02-10'));
  check('...and is drawn with the grades held then', on(best, '2028-02-10', 1) === 'gold' && on(best, '2028-02-10', 2) === 'gold');
  check('...not one still to come', bestWindowAt(best, T('2028-01-20')) === T('2028-01-10'));
  check('...and there is none without a grade', bestWindowAt(state([['none', '2028-01-10']]), T('2028-12-01')) === null);

  // A Gold long gone, then a new answer: what the review page says it went from and to.
  store.clear();
  store.set('catechesis-progress-v4', JSON.stringify(state([['gold', '2020-01-10']])));
  const real = Date.now;
  Date.now = () => T('2027-06-01');
  check('a lost grade starts again', getSessionQuestions()[0].id === 1 && recordAnswer(1, 'bronze').before === 'new');

  check('a grade running out puts the window below its best', belowBest(state([['gold', '2020-01-10']])));
  Date.now = real;
  // Clear window: empty, with every answer and the best window kept.
  store.set('catechesis-progress-v4', JSON.stringify(state([['gold', '2026-05-01']], [['none', '2026-05-02']], [['silver', '2026-05-03']])));
  const copy = exportProgress();
  clearWindow(new Date(T('2026-05-20')));
  const cleared = loadProgress();
  check('clearing empties the window', [1, 2, 3].every((id) => questionMark(cleared, id) === 'new'));
  check('...and does not say a grade disappeared', !belowBest(cleared));
  check('...and keeps every answer', [1, 2, 3].every((id) => cleared.questions[id].history!.length === 1));
  check('...and the best window', on(progressAt(cleared, bestWindowAt(cleared)!), '2026-05-03') === 'gold' && bestWindowAt(cleared) === T('2026-05-03'));
  check('...and is not counted as grades disappearing', gradesLost(cleared, T('2026-05-10'), T('2026-06-01')).length === 0);
  check('...and is one moment in the replay', windowTimes(cleared).length === 4, windowTimes(cleared));
  recordAnswer(1, 'bronze');
  check('an answer after it shows by itself', questionMark(loadProgress(), 1) === 'bronze' && questionMark(loadProgress(), 3) === 'new');
  clearWindow();
  check('a second clear keeps the first', loadProgress().questions[1].clears!.length === 2 && loadProgress().questions[3].clears!.length === 1);
  importProgress(copy, 'merge');
  check('merging a copy from before the clear leaves it cleared', questionMark(loadProgress(), 1) === 'new' && questionMark(loadProgress(), 3) === 'new');
  resetProgress();
  check('reset deletes everything, the best window too', bestWindowAt(loadProgress()) === null);
  Date.now = real;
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

console.log('settings migration');
{
  store.clear();
  store.set('catechesis-settings-v1', JSON.stringify({ feedbackLevel: 'full-repeat', listenWait: '3', readAnswer: true }));
  const s = loadSettings();
  check('Full + answer becomes Full', s.feedbackLevel === 'full' && !s.separateFeedback, s);
  check('read answer back is dropped', !('readAnswer' in s), s);
  check('a 3 second wait stays 3 seconds', s.listenWait === '3', s);
  store.set('catechesis-settings-v1', JSON.stringify({ listenWait: '1.5' }));
  check('a 1.5 second wait rounds to 2 seconds', loadSettings().listenWait === '2');
  store.set('catechesis-settings-v1', JSON.stringify({ listenWait: 'forever' }));
  check('no limit stays no limit', loadSettings().listenWait === 'forever');
  store.set('catechesis-settings-v1', JSON.stringify({ feedbackLevel: 'brief' }));
  check('Brief becomes Limited', loadSettings().feedbackLevel === 'limited');
  store.set('catechesis-settings-v1', JSON.stringify({ feedbackLevel: 'repeat', listenWait: 'bogus' }));
  const r = loadSettings();
  check('Say answer becomes Limited', r.feedbackLevel === 'limited', r);
  check('an unknown wait falls back to 10 seconds', r.listenWait === '10', r);
  store.set('catechesis-settings-v1', JSON.stringify({ feedbackLevel: 'none', handsFree: false, sayDone: true }));
  const n = loadSettings();
  check('None stays None', n.feedbackLevel === 'none', n);
  check('Hands-free off becomes waiting for Next', n.nextWait === 'never', n);
  check('voice commands are dropped', !('sayDone' in n) && !('voiceCommands' in n), n);
  store.set('catechesis-settings-v1', JSON.stringify({ showMarked: false, showCorrect: false, sayTip: true }));
  check('the version before: neither answer shown becomes None', loadSettings().feedbackLevel === 'none');
  store.set('catechesis-settings-v1', JSON.stringify({ showMarked: false, showCorrect: true }));
  check('the version before: the correct answer shown becomes Full', loadSettings().feedbackLevel === 'full');
  store.set('catechesis-settings-v1', JSON.stringify({ handsFree: false, nextWait: '0' }));
  check('a saved review time wins over an old hands-free', loadSettings().nextWait === '0');
  store.set('catechesis-settings-v1', JSON.stringify({ separateFeedback: true, feedbackLevel: 'none', heardLevel: 'limited' }));
  const sep = loadSettings();
  check('separate levels are kept', sep.separateFeedback && sep.feedbackLevel === 'none' && sep.heardLevel === 'limited', sep);
  store.set('catechesis-settings-v1', JSON.stringify({ answerStyle: 'sing', nextWait: 'soon', feedbackLevel: 'loud', separateFeedback: 'yes' }));
  const bad = loadSettings();
  check('unreadable values fall back to the defaults', bad.answerStyle === 'hands-free' && bad.nextWait === '5' && bad.feedbackLevel === 'full' && !bad.separateFeedback, bad);
  store.clear();
  const d = loadSettings();
  check('the defaults', d.feedbackLevel === 'full' && !d.separateFeedback && d.heardLevel === 'full' && d.answerStyle === 'hands-free' && d.listenWait === '10' && d.nextWait === '5', d);
}

console.log('what is said after a result (resultSpeech.ts)');
{
  const say = (p: Partial<Settings>) => spokenParts({ ...loadSettings(), ...p });
  const same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);
  check('one level, Full: the feedback sentence', same(say({ feedbackLevel: 'full' }), { tip: true, correct: false }));
  check('one level, Limited: only the grade', same(say({ feedbackLevel: 'limited' }), { tip: false, correct: false }));
  check('one level, None: only the grade', same(say({ feedbackLevel: 'none' }), { tip: false, correct: false }));
  check('heard Full: grade, feedback and full answer', same(say({ separateFeedback: true, feedbackLevel: 'none', heardLevel: 'full' }), { tip: true, correct: true }));
  check('heard Limited: grade and feedback', same(say({ separateFeedback: true, heardLevel: 'limited' }), { tip: true, correct: false }));
  check('heard None: only grade', same(say({ separateFeedback: true, heardLevel: 'none' }), { tip: false, correct: false }));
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

console.log('\nsession history (sessionStore.ts)');
{
  const t = (s: number) => new Date(Date.UTC(2026, 0, 2, 10, 0, s));
  const id = beginSession('categories', 'The First Commandment', [45, 46, 47, 48], undefined, t(0));
  recordAnswer(45, 'gold', undefined, activeSessionId());
  logEvent({ kind: 'answer', q: 45, level: 'gold' }, t(10));
  logEvent({ kind: 'restart', q: 46 }, t(20));
  logEvent({ kind: 'answer', q: 46, level: 'silver' }, t(30));
  logEvent({ kind: 'cut-short', q: 46 }, t(31));
  logEvent({ kind: 'skip', q: 47 }, t(40));
  endRun(false, t(50));
  beginRun('next', 'The Second Commandment', [49, 50], t(60));
  logEvent({ kind: 'answer', q: 49, level: 'bronze', box: true }, t(70));
  endSession(t(80));
  const [s] = loadSessions();
  check('a session keeps where it started and each run', s.id === id && s.from === 'categories' && s.runs.length === 2 && s.runs[1].via === 'next', s);
  check('Next carries on the same session', loadSessions().length === 1);
  check('the answer is tied to its session', loadProgress().questions[45].history!.at(-1)!.session === id);
  check('answers per question', JSON.stringify([...lastAnswers(s.runs[0])]) === JSON.stringify([[45, 'gold'], [46, 'silver']]));
  check('unreached leaves out skipped questions', JSON.stringify(unreached(s.runs[0])) === '[48]', unreached(s.runs[0]));
  check('ending closes the open run and the session', s.endedAt === t(80).toISOString() && s.runs[1].endedAt === s.endedAt && activeSessionId() === null);
  logEvent({ kind: 'skip', q: 1 });
  check('nothing is logged outside a session', JSON.stringify(loadSessions()[0]) === JSON.stringify(s));
  const ids = (xs: number[]) => setsCovering(xs).map((x) => x.id).join();
  check('areas: a whole category', ids(Array.from({ length: 37 }, (_, i) => 45 + i)) === 'c6');
  check('areas: a lone question gives its section', ids([46]) === 's14');
  // Retry on a result: the retried answer replaces the first in the session, and progress keeps both.
  store.clear();
  beginSession('categories', 'The First Commandment', [45, 46], undefined, t(0));
  recordAnswer(45, 'silver', undefined, activeSessionId());
  logEvent({ kind: 'answer', q: 45, level: 'silver' }, t(10));
  logEvent({ kind: 'retry', q: 45 }, t(15));
  logEvent({ kind: 'too-long', q: 45 }, t(140));
  recordAnswer(45, 'bronze', undefined, activeSessionId());
  logEvent({ kind: 'answer', q: 45, level: 'bronze' }, t(150));
  endSession(t(160));
  const [r] = loadSessions()[0].runs;
  check('a retry: the latest answer counts in the session', lastAnswers(r).get(45) === 'bronze', [...lastAnswers(r)]);
  check('a retry: the question still counts as reached', JSON.stringify(unreached(r)) === '[46]', unreached(r));
  const p45 = loadProgress().questions[45];
  check('a retry: progress keeps both attempts and the best grade', p45.attempts === 2 && p45.history!.length === 2 && p45.best === 'silver' && p45.last === 'bronze', p45);
  check('areas: two sections', ids([45, 46, 47, 48, 49, 50, 51, 52]) === 's14,s15');
}

console.log('export and import');
{
  store.clear();
  recordAnswer(1, 'bronze');
  recordAnswer(2, 'silver');
  beginSession('jump-in', 'A', [1, 2], undefined, new Date(Date.UTC(2026, 0, 1)));
  endSession();
  const file = parseProgressFile(JSON.stringify({ app: 'an earlier name', ...exportProgress() })); // older exports name the app
  check('an export reads back', Object.keys(file.progress.questions).length === 2 && file.sessions.length === 1);
  let bad = '';
  try {
    parseProgressFile('{"hello":1}');
  } catch (e) {
    bad = (e as Error).message;
  }
  check('a file that is not an export is refused', bad.includes("isn't"), bad);

  // The other device carried on from the same start: more on Q1, and Q3 too.
  store.clear();
  importProgress(file, 'replace');
  recordAnswer(1, 'gold');
  recordAnswer(3, 'bronze');
  beginSession('window', 'B', [3], undefined, new Date(Date.UTC(2026, 0, 2)));
  endSession();
  const other = exportProgress();

  importProgress(file, 'replace');
  check('replace puts back exactly the file', JSON.stringify(loadProgress()) === JSON.stringify(file.progress) && loadSessions().length === 1);
  importProgress(other, 'merge');
  const p = loadProgress();
  check('merge keeps the best medal', mark(1) === 'gold' && mark(2) === 'silver' && mark(3) === 'bronze');
  check('merge counts shared attempts once', p.questions[1].attempts === 2 && p.questions[1].history!.length === 2 && p.totalAttempts === 4, p);
  check('merge joins session history', loadSessions().map((s) => s.from).join() === 'jump-in,window');
  importProgress(other, 'merge');
  check('merging the same file again changes nothing', loadProgress().totalAttempts === 4 && loadSessions().length === 2);
}

console.log('\nprofile figures (profile.ts)');
{
  const base = { version: 4 as const, streak: 0, longestStreak: 0, lastCompletedDate: null, sessionsCompleted: 0, totalAttempts: 0 };
  // Local times, so the days are the same wherever this runs.
  const at = (day: number, h = 12, m = 0, month = 2) => new Date(2026, month, day, h, m).toISOString();
  const now = new Date(2026, 2, 30, 9);
  const run = (day: number, completed = true, month = 2) => ({
    via: 'start' as const, title: '', ids: [1], startedAt: at(day, 12, 0, month), endedAt: at(day, 12, 4, month), completed, handsFree: true, editBeforeSubmit: false, events: [],
  });
  const session = (...runs: ReturnType<typeof run>[]) => ({ id: runs[0].startedAt, from: 'window' as const, startedAt: runs[0].startedAt, runs });

  const none = profileFigures({ ...base, questions: {} }, [], now);
  check('nothing answered gives zeros and no dates', none.joined === null && none.top === null && none.answers + none.tried + none.goldAnswers + none.goldRun + none.streak + none.bestStreak + none.practisedMs === 0, none);

  const h = (level: 'gold' | 'silver', m: number) => ({ level, at: at(5, 12, m) });
  const f = profileFigures({ ...base, questions: {
    1: { attempts: 3, best: 'gold', last: 'gold', lastAt: at(5, 12, 4), history: [h('gold', 1), h('silver', 3), h('gold', 4)] },
    2: { attempts: 3, best: 'gold', last: 'gold', lastAt: at(5, 12, 5), firstAt: at(1), history: [h('gold', 2), h('gold', 5)] },
    3: { attempts: 1, best: 'gold', last: 'gold', lastAt: null },
  } }, [], now);
  check('answers count repeats; tried counts questions', f.answers === 7 && f.tried === 3, f);
  check('a Gold from before attempts were kept counts once', f.goldAnswers === 5, f);
  check('the Gold run goes across questions and a Silver ends it', f.goldRun === 2, f);
  check('joined is the first answer, even one from before attempts were kept', f.joined === Date.parse(at(1)), f);
  check('a tie for most practised goes to the earlier question', f.top?.id === 1 && f.top.times === 3, f);

  const streak = (sessions: ReturnType<typeof session>[], saved = {}, when = now) => {
    const s = profileFigures({ ...base, ...saved, questions: {} }, sessions, when);
    return `${s.streak}/${s.bestStreak}`;
  };
  // 29 March 2026 is when UK clocks go forward.
  check('days in a row count, across a clock change', streak([session(run(28)), session(run(29), run(29)), session(run(30))]) === '3/3');
  check('yesterday keeps the streak going', streak([session(run(28)), session(run(29))]) === '2/2');
  check('a missed day ends it but keeps the best', streak([session(run(27)), session(run(28))]) === '0/2');
  check('a session not finished does not count', streak([session(run(29)), session(run(30, false))]) === '1/1');
  check('a streak from before sessions were kept counts', streak([], { streak: 6, longestStreak: 9, lastCompletedDate: '2026-03-29' }) === '6/9');
  check('an old saved streak is over', streak([], { streak: 6, longestStreak: 9, lastCompletedDate: '2026-03-27' }) === '0/9');

  const open = { ...run(5), endedAt: undefined, completed: undefined, events: [{ kind: 'skip' as const, q: 1, at: at(5, 12, 2) }, { kind: 'skip' as const, q: 1, at: at(5, 20) }] };
  const practised = profileFigures({ ...base, questions: {} }, [{ ...session(run(5)), runs: [open] }], now).practisedMs;
  check('a long gap counts as 5 minutes, in a session cut off too', practised === 7 * 60_000, practised);
}

void (async () => {
  console.log('\nthe lines said after a result (resultSpeech.ts)');
  // A Bronze answer, with answerAsFeedback set either way.
  const bronze = { ...gradeAnswer({ id: 1 }, 'to glorify God'), level: 'bronze' as const, feedback: 'Tip.' };
  const said = async (p: Partial<Settings>, answerAsFeedback: boolean) =>
    resultUtterances({ ...bronze, answerAsFeedback }, 'The answer.', spokenParts({ ...loadSettings(), ...p }))
      .slice(1) // the grade, always said first
      .map((u) => (u.text === 'Tip.' ? 'tip' : 'answer'))
      .join();
  const sep = (heardLevel: 'full' | 'limited' | 'none') => ({ separateFeedback: true, heardLevel });
  check('Full says the tip', (await said({ feedbackLevel: 'full' }, false)) === 'tip');
  check('Limited says only the grade', (await said({ feedbackLevel: 'limited' }, false)) === '');
  check('Limited says only the grade, even when the answer is the feedback', (await said({ feedbackLevel: 'limited' }, true)) === '');
  check('Full says the answer when it is the feedback', (await said({ feedbackLevel: 'full' }, true)) === 'answer');
  check('None says only the grade, even when the answer is the feedback', (await said({ feedbackLevel: 'none' }, true)) === '');
  check('heard Full says the tip and the answer', (await said(sep('full'), false)) === 'tip,answer');
  check('heard Full says the answer once when it is the feedback', (await said(sep('full'), true)) === 'answer');
  check('heard Limited says the tip', (await said(sep('limited'), false)) === 'tip');
  check('heard None says only the grade', (await said(sep('none'), true)) === '');

  // Page addresses (pageUrl.ts).
  const page = (hash: string) => JSON.stringify(pageInUrl(hash));
  check('#q107 opens question 107', page('#q107') === '{"kind":"question","id":107}');
  check('#q5-history opens its answer history', page('#q5-history') === '{"kind":"details","id":5}');
  check('#window opens the window', page('#window') === '{"kind":"view","view":"progress"}');
  check('#settings-mic opens the microphone test', page('#settings-mic') === '{"kind":"settings","page":"mic"}');
  check('#settings-delete opens the data deletion page', page('#settings-delete') === '{"kind":"settings","page":"delete"}');
  check('no page for a session, an unknown question or nothing', ['#session', '#review', '#q0', '#q108', '#q5x', '#settings-x', '#', ''].every((h) => pageInUrl(h) === null));

  console.log(failures === 0 ? '\nall progress checks passed' : `\n${failures} progress check(s) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
})();

