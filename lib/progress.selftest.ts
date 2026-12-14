/**
 * Checks for progress tracking (progressStore.ts): per-mode mastery, streak
 * recording and the v1 migration. Run with:
 *
 *   npm run test:progress
 */
import {
  getSessionQuestions,
  getStatusCounts,
  isSlipping,
  loadProgress,
  questionStatus,
  recordAnswer,
  recordSessionComplete,
} from './progressStore';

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

console.log('mastery');
{
  store.clear();
  const first = recordAnswer('easy', 1, 100, 'a');
  check('a first pass makes a question familiar', first.before === 'new' && first.after === 'familiar', first);
  recordAnswer('easy', 1, 100, 'a');
  recordAnswer('easy', 1, 100, 'a');
  check('repeats in one session count once', questionStatus(loadProgress(), 'easy', 1) === 'familiar');
  recordAnswer('easy', 1, 89, 'b');
  check('a score under 90 is not a pass', loadProgress().questions.easy[1].passSessions.length === 1);
  recordAnswer('easy', 1, 90, 'b');
  const third = recordAnswer('easy', 1, 95, 'c');
  check('three sessions with a pass make it mastered', third.after === 'mastered', third);
  check('modes are tracked independently', questionStatus(loadProgress(), 'hard', 1) === 'new');
  recordAnswer('easy', 1, 40, 'd');
  check('a later miss keeps mastery but flags it', isSlipping(loadProgress(), 'easy', 1) && questionStatus(loadProgress(), 'easy', 1) === 'mastered');
  recordAnswer('easy', 2, 10, 'd');
  const counts = getStatusCounts(loadProgress(), 'easy');
  check('status counts add up to 107', counts.mastered === 1 && counts.learning === 1 && counts.new === 105, counts);
  check('a session starts at the first unmastered question', getSessionQuestions('easy', [1, 2, 3])[0].id === 2);
  check('other modes start from the top', getSessionQuestions('hard', [1, 2, 3])[0].id === 1);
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
  const v1 = JSON.stringify({ streak: 4, lastCompletedDate: '2026-01-01', bestScores: { 1: 100, 2: 50 } });
  store.set('catechism-voice-progress-v1', v1);
  const s = loadProgress();
  check('a v1 pass counts once, in Easy only', questionStatus(s, 'easy', 1) === 'familiar' && questionStatus(s, 'hard', 1) === 'new');
  check('a v1 low score is "learning"', questionStatus(s, 'easy', 2) === 'learning');
  check('streak carries over', s.streak === 4 && s.longestStreak === 4);
  recordAnswer('easy', 1, 100, 'a');
  recordAnswer('easy', 1, 100, 'b');
  check('two more sessions master a migrated question', questionStatus(loadProgress(), 'easy', 1) === 'mastered');
  check('the v1 data is left in place', store.get('catechism-voice-progress-v1') === v1);
}

console.log(failures === 0 ? '\nall progress checks passed' : `\n${failures} progress check(s) FAILED`);
process.exit(failures === 0 ? 0 : 1);
