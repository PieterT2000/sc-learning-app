/**
 * Checks for what Jump in recommends (jumpIn.ts). Run with:
 *
 *   npm run test:jumpin
 */
import { jumpInAhead, recommendJumpIn, rangeLabel, titleFor, MIN_SESSION, SESSION_SIZE, RESUME_WITHIN_DAYS, STALE_AFTER_DAYS } from './jumpIn';
import type { Level } from './levels';
import type { ProgressState, QuestionStats } from './progressStore';
import type { SessionRecord } from './sessionStore';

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

const NOW = new Date('2026-12-20T12:00:00Z');
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

/** A progress state from [ids, best grade, days since last practised, latest grade (default the best)]. */
function progress(...groups: Array<[number[], Level, number, Level?]>): ProgressState {
  const questions: Record<number, QuestionStats> = {};
  for (const [ids, best, days, last] of groups) {
    for (const id of ids) questions[id] = { attempts: 1, best, last: last ?? best, lastAt: ago(days) };
  }
  return { version: 4, streak: 0, longestStreak: 0, lastCompletedDate: null, sessionsCompleted: 0, totalAttempts: Object.keys(questions).length, questions };
}

function session(ids: number[], answered: number[], opts: { completed?: boolean; endedDaysAgo?: number } = {}): SessionRecord {
  const at = ago(opts.endedDaysAgo ?? 0.1);
  return {
    id: at,
    from: 'jump-in',
    startedAt: at,
    endedAt: at,
    runs: [
      {
        via: 'start',
        title: 'x',
        ids,
        startedAt: at,
        endedAt: at,
        completed: opts.completed,
        handsFree: true,
        editBeforeSubmit: false,
        events: answered.map((q) => ({ kind: 'answer' as const, q, at, level: 'gold' as Level })),
      },
    ],
  };
}

console.log('labels');
{
  check('a run', rangeLabel(range(12, 23)) === 'Q12–23');
  check('one question', rangeLabel([7]) === 'Q7');
  check('two runs', rangeLabel([12, 13, 14, 20]) === 'Q12–14, 20');
  check('many runs', rangeLabel([1, 3, 5, 7]) === '4 questions from Q1');
  check('exactly an area takes its name', titleFor(range(13, 19)) === 'The Fall');
  check('a section takes its name', titleFor(range(4, 6)) === 'What God is');
  check('otherwise a range', titleFor(range(12, 23)) === 'Questions 12–23');
  check('one question', titleFor([5]) === 'Question 5');
  check('the whole catechism is not an area', titleFor(range(1, 107)) === 'Questions 1–107');
}

console.log('a new learner');
{
  const r = recommendJumpIn(progress(), [], NOW);
  check('starts at the beginning', r.kind === 'start' && r.title === 'Questions 1–6' && r.range === 'Q1–6' && r.ids.length === SESSION_SIZE, r);
}

console.log('after finishing a first session');
{
  const r = recommendJumpIn(progress([range(1, 12), 'gold', 0.01]), [session(range(1, 12), range(1, 12), { completed: true })], NOW);
  check('moves on to new questions', r.kind === 'practise' && r.range === 'Q13–18' && r.reason === '6 new', r);
  const a = recommendJumpIn(progress([range(1, 12), 'bronze', 0.01]), [session(range(1, 12), range(1, 12), { completed: true })], NOW);
  check('Bronze just practised still moves on', a.range === 'Q13–18', a);
}

console.log('gaps');
{
  // Everything answered and Gold two days ago, so nothing is new and only what is changed below needs work.
  const all = (...more: Array<[number[], Level, number, Level?]>) => {
    const state = progress([range(1, 107), 'gold', 2]);
    Object.assign(state.questions, progress(...more).questions);
    return state;
  };
  const weak = recommendJumpIn(all([range(14, 18), 'bronze', 2]), [], NOW);
  check('Bronze questions are covered', range(14, 18).every((id) => weak.ids.includes(id)) && weak.kind === 'practise', weak);
  check('and said to need strengthening', weak.reason === '5 to strengthen', weak);
  check('with the run trimmed to them', weak.range === 'Q14–18', weak);
  const many = recommendJumpIn(all([range(14, 30), 'bronze', 2]), [], NOW);
  check('a run never exceeds its length', many.ids.length === SESSION_SIZE, many);
  const slipped = recommendJumpIn(all([[22], 'gold', 2, 'none']), [], NOW);
  check('a question that slipped is covered', slipped.ids.includes(22), slipped);
  const noGrade = recommendJumpIn(progress([range(1, 107), 'silver', 2], [range(33, 34), 'none', 2]), [], NOW);
  check('no grade outweighs Silver', noGrade.ids.includes(33) && noGrade.ids.includes(34), noGrade);
  const stale = recommendJumpIn(all([range(5, 9), 'gold', STALE_AFTER_DAYS + 5]), [], NOW);
  check('Gold not practised for weeks is refreshed', stale.range === 'Q5–9' && stale.reason === '5 to refresh', stale);
  const one = recommendJumpIn(all([[40], 'gold', 2, 'none']), [], NOW);
  check('a lone question that slipped makes a short run', one.ids.includes(40) && one.ids.length >= MIN_SESSION && one.ids.length < SESSION_SIZE, one);
  const mixed = recommendJumpIn(progress([range(1, 20), 'gold', 2], [range(16, 20), 'bronze', 2]), [], NOW);
  check('weak questions come before new ones, which fill the rest of the run', mixed.range === 'Q16–21' && mixed.reason === '1 new · 5 to strengthen', mixed);
}

console.log('new questions');
{
  const near = recommendJumpIn(progress([range(1, 10), 'gold', 3]), [], NOW);
  check('are not taken from far beyond the learner', Math.max(...near.ids) <= 10 + SESSION_SIZE, near);
  const far = recommendJumpIn(progress([range(1, 12), 'gold', 0.01], [range(40, 44), 'bronze', 3]), [], NOW);
  check('a started area beats gaps ahead of it', range(40, 44).every((id) => far.ids.includes(id)), far);
}

console.log('picking up');
{
  const sessions = [session(range(12, 23), range(12, 18))];
  const r = recommendJumpIn(progress([range(12, 18), 'gold', 0.1]), sessions, NOW);
  check('an unfinished session is picked up', r.kind === 'resume' && r.range === 'Q19–23' && r.reason === 'Pick up where you left off', r);
  const long = recommendJumpIn(progress([range(12, 14), 'gold', 0.1]), [session(range(12, 23), range(12, 14))], NOW);
  check('as far as a run goes', long.kind === 'resume' && long.range === 'Q15–20', long);
  check('a finished one is not', recommendJumpIn(progress([range(12, 23), 'gold', 0.1]), [session(range(12, 23), range(12, 23), { completed: true })], NOW).kind !== 'resume');
  check('one left long ago is not', recommendJumpIn(progress([range(12, 16), 'gold', RESUME_WITHIN_DAYS + 2]), [session(range(12, 23), range(12, 16), { endedDaysAgo: RESUME_WITHIN_DAYS + 2 })], NOW).kind !== 'resume');
  check('one with nothing answered is not', recommendJumpIn(progress([range(1, 5), 'gold', 5]), [session(range(12, 23), [])], NOW).kind !== 'resume');
}

console.log('all Gold');
{
  const r = recommendJumpIn(progress([range(1, 50), 'gold', 3], [range(51, 107), 'gold', 6]), [], NOW);
  check('keeps the oldest fresh', r.kind === 'refresh' && r.ids.length === SESSION_SIZE && r.ids[0] >= 51, r);
}

console.log('grades running out');
{
  const LATER = new Date('2028-06-20T12:00:00Z');
  const since = (days: number) => new Date(LATER.getTime() - days * 86_400_000).toISOString();
  const state = progress([range(1, 107), 'gold', 0]);
  for (const id of range(1, 107)) state.questions[id].lastAt = since(20);
  for (const id of range(20, 25)) state.questions[id] = { attempts: 1, best: 'none', last: 'none', lastAt: since(20) };
  for (const id of [61, 62, 63]) state.questions[id].lastAt = since(88);
  const going = recommendJumpIn(state, [], LATER);
  check('grades about to go come first', [61, 62, 63].every((id) => going.ids.includes(id)) && going.reason.startsWith('3 about to disappear'), going);
  for (const id of range(1, 107)) state.questions[id] = { attempts: 1, best: 'gold', last: 'gold', lastAt: since(2) };
  for (const id of range(80, 85)) state.questions[id].lastAt = since(200);
  const gone = recommendJumpIn(state, [], LATER);
  check('grades that have gone are to refresh', gone.range === 'Q80–85' && gone.reason === '6 to refresh', gone);
}

console.log('ahead, for the Android widget');
{
  const state = progress([range(12, 18), 'gold', 0.1]);
  const sessions = [session(range(12, 23), range(12, 18))];
  const ahead = jumpInAhead(state, sessions, NOW);
  const now = recommendJumpIn(state, sessions, NOW);
  check('starts with what the button says now', ahead[0].from === NOW.getTime() && ahead[0].range === now.range && ahead[0].reason === now.reason, ahead);
  check('drops the unfinished session once it is old', ahead.length > 1 && ahead[ahead.length - 1].reason !== now.reason, ahead);
  check('each entry is what the button would say then', ahead.every((e) => recommendJumpIn(state, sessions, new Date(e.from)).range === e.range), ahead);
}

console.log(failures === 0 ? '\nall jump in checks passed' : `\n${failures} jump in check(s) FAILED`);
process.exit(failures === 0 ? 0 : 1);
