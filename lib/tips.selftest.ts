/**
 * Checks for which pop-up appears, and when (tips.ts). Run with:
 *
 *   npm run test:tips
 */
import { parseFeedback } from './feedback';
import type { Level } from './levels';
import { loadSettings, type Attempt, type ProgressState } from './progressStore';
import type { SessionEvent, SessionRecord } from './sessionStore';
import { canShow, endMissing, homeTip, resultTip, TIPS, type HomeFacts, type ResultFacts, type TipStore } from './tips';

let failures = 0;
function check(name: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}`);
  if (!ok) console.log('       got', JSON.stringify(got), 'want', JSON.stringify(want));
}

const NOW = new Date('2026-12-30T12:00:00Z');
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const store = (patch: Partial<TipStore> = {}): TipStore => ({ seen: {}, used: {}, tour: 'done', ...patch });

/** Questions answered: [ids, grades oldest first, days ago]. */
const progress = (...groups: Array<[number[], Level[], number]>): ProgressState => {
  const rank = { none: 0, bronze: 1, silver: 2, gold: 3 };
  const questions: ProgressState['questions'] = {};
  for (const [ids, levels, days] of groups)
    for (const id of ids)
      questions[id] = {
        attempts: levels.length,
        best: levels.reduce((a, b) => (rank[b] > rank[a] ? b : a)),
        last: levels[levels.length - 1],
        lastAt: ago(days),
        history: levels.map((level) => ({ at: ago(days), level, session: ago(days) }) as Attempt),
      };
  return { questions } as ProgressState;
};
const answer = (q: number, level: Level = 'gold') => ({ kind: 'answer', q, level, at: ago(0) }) as SessionEvent;
const did = (kind: string, q: number) => ({ kind, q, at: ago(0) }) as SessionEvent;
const session = (events: SessionEvent[], patch: Partial<SessionRecord> = {}, days = 0, completed = true): SessionRecord =>
  ({ id: ago(days), from: 'question', startedAt: ago(days), runs: [{ via: 'start', title: '', ids: events.map((e) => (e as { q: number }).q), startedAt: ago(days), completed, handsFree: false, editBeforeSubmit: false, events }], ...patch }) as SessionRecord;

const home = (patch: Partial<HomeFacts>) =>
  homeTip({ progress: progress([[1], ['gold'], 0]), sessions: [], settings: loadSettings(), store: store(), synced: false, inBrowser: false, micBlocked: false, now: NOW, chance: 1, ...patch });

console.log('Arriving on Home');
check('nothing to say to a new user', home({}), null);
check('a whole window at gold', home({ progress: progress([range(1, 107), ['gold'], 1]) })?.[0], 'allGold');
check('a whole window with one silver', home({ progress: progress([range(1, 106), ['gold'], 1], [[107], ['silver'], 1]) })?.[0], 'allSilver');
check('a whole window with one bronze', home({ progress: progress([range(1, 106), ['gold'], 1], [[107], ['bronze'], 1]) })?.[0], 'allBronze');
check('fifteen left', home({ progress: progress([range(1, 92), ['gold'], 1]) }), ['nearly', { n: 15 }]);
check('half the window', home({ progress: progress([range(1, 54), ['gold'], 1]) })?.[0], 'half');
check('no grade twice', home({ progress: progress([[4], ['none', 'none'], 0]), sessions: [session([answer(4, 'none')])] }), ['stuck', { q: 4 }]);
check('gold lost', home({ progress: progress([[4], ['gold', 'bronze'], 0]), sessions: [session([answer(4, 'bronze')])] }), ['slipped', { q: 4 }]);
check('three weeks away', home({ progress: progress([[4], ['gold'], 22]) }), ['away', { weeks: 'three' }]);
check('a week without sync', home({ progress: progress([[4], ['gold'], 8]) })?.[0], 'carry');
check('a week with sync', home({ progress: progress([[4], ['gold'], 8]), synced: true }), null);
check('not heard last time', home({ store: store({ unheard: true }) })?.[0], 'mic');
check('not heard, but the microphone is blocked', home({ store: store({ unheard: true }), micBlocked: true }), null);
check('five from Jump in', home({ sessions: range(1, 5).map(() => session([answer(1)], { from: 'jump-in' })) })?.[0], 'choose');
check('five from categories', home({ sessions: range(1, 5).map(() => session([answer(1)], { from: 'categories' })) })?.[0], 'jump');
check('never one already seen', home({ progress: progress([range(1, 54), ['gold'], 1]), store: store({ seen: { half: ago(1) } }) }), null);
check('never about something already used', home({ progress: progress([range(1, 54), ['gold'], 1]), store: store({ used: { 'full-screen': true } }) }), null);
check('none once turned off', home({ progress: progress([range(1, 107), ['gold'], 1]), store: store({ off: true }) }), null);

console.log('On a result');
const known = store({ seen: { chips: ago(1) } });
const result = (events: SessionEvent[], patch: Partial<ResultFacts> = {}) =>
  resultTip({ progress: progress(), sessions: [session(events)], settings: { ...loadSettings(), feedbackLevel: 'full', nextWait: '5', listenWait: '5' } as ResultFacts['settings'], store: known, cutOff: 0, pauses: 0, ...patch });
check('the first result', result([answer(1)], { store: store() }), 'chips');
check('gold needs nothing', result([answer(1)]), null);
check('first silver', result([answer(1, 'silver')]), 'retry');
check('first bronze', result([answer(1, 'bronze')]), 'retryBronze');
check('first no grade', result([answer(1, 'none')]), 'retryNone');
check('cut off twice', result([answer(1, 'bronze')], { cutOff: 2 }), 'cut');
check('the last result moved on by itself', result([answer(1, 'bronze'), answer(2)]), 'hold');
check('Next pressed early five times', result([...range(1, 5).flatMap((q) => [answer(q), did('cut-short', q)]), answer(6)]), 'hurry');
check('three results paused', result([answer(1)], { pauses: 3 }), 'linger');
check('five golds', result(range(1, 5).map((q) => answer(q))), 'golds');

console.log('The rest');
check('last two words missing', endMissing([{ op: 0 }, { op: 0 }, { op: -1 }, { op: -1 }]), true);
check('only the last word missing', endMissing([{ op: 0 }, { op: -1 }, { op: 0 }, { op: -1 }]), false);
check('every pop-up says something', Object.values(TIPS).every((t) => t.why && t.steps.length && t.steps.every((x) => x.says)), true);
check('a fresh store can show any', Object.keys(TIPS).every((k) => canShow(k as keyof typeof TIPS, store())), true);
check('feedback is trimmed', parseFeedback('  Hello \n'), 'Hello');
check('empty, long and odd feedback is refused', [parseFeedback('  '), parseFeedback('x'.repeat(5001)), parseFeedback({})], [null, null, null]);

if (failures) {
  console.log(`\n${failures} failed`);
  process.exit(1);
}
console.log('\nAll passed');
