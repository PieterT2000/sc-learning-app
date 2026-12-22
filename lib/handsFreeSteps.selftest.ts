/**
 * Checks for the rules a Hands-Free session follows (handsFreeSteps.ts). Run with:
 *
 *   npm run test:handsfree
 */
import {
  afterListen,
  afterMiss,
  canRestart,
  canSkip,
  finishOutcome,
  listenFrame,
  newListen,
  opensTyped,
  primaryAction,
  resumeListen,
  MIN_ANSWER_MS,
  NEXT_AFTER_RESULT_MS,
  type FrameChange,
  type Listen,
} from './handsFreeSteps';
import type { ListenTimings } from './handsFreeConfig';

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

const STALL = 5000;
const WAIT: ListenTimings = { trailingSilenceMs: 3000, noSpeechMs: 10_000, maxRecordingMs: 180_000 };
const FOREVER: ListenTimings = { trailingSilenceMs: null, noSpeechMs: null, maxRecordingMs: 600_000 };

/** Feeds readings every 50 ms, speaking where `speaking(t)` says so, until the listen finishes or `until` ms pass. */
function run(t: ListenTimings, speaking: (ms: number) => boolean, until: number, listen: Listen = newListen(0)) {
  const phases: string[] = [];
  let last: FrameChange = {};
  for (let ms = 0; ms <= until; ms += 50) {
    last = listenFrame(listen, speaking(ms), ms, t, STALL);
    if (last.phase && phases[phases.length - 1] !== last.phase) phases.push(last.phase);
    if (last.finish) return { finish: last.finish, at: ms, phases, ring: last.ring };
  }
  return { finish: undefined, at: until, phases, ring: last.ring };
}

console.log('listening');
{
  const r = run(WAIT, (ms) => ms >= 1000 && ms < 4000, 20_000);
  check('speech then 3 s of quiet ends the answer', r.finish === 'answered' && r.at > 7000 && r.at <= 7100, r);
  check('the ring is full as it ends', r.ring === 1, r);
  check('speaking moves the phase to capturing', r.phases[0] === 'capturing', r);

  const quiet = run(WAIT, () => false, 20_000);
  check('nothing said for 10 s is a miss', quiet.finish === 'no-answer' && quiet.at > 10_000 && quiet.at <= 10_050, quiet);
  check('nothing said for 5 s shows the nudge first', quiet.phases[0] === 'stalled', quiet);

  const pause = run(WAIT, (ms) => (ms >= 0 && ms < 1000) || (ms >= 3000 && ms < 4000), 20_000);
  check('a pause shorter than the wait does not end the answer', pause.finish === 'answered' && pause.at > 7000, pause);

  const forever = run(FOREVER, (ms) => ms < 1000, 599_000);
  check('with no wait set, quiet never ends the answer', forever.finish === undefined, forever);
  const longest = run(FOREVER, (ms) => ms < 1000, 700_000);
  check('the longest listen ends it as answered once something was said', longest.finish === 'answered' && longest.at > 600_000, longest);
  const longestQuiet = run(FOREVER, () => false, 700_000);
  check('...and as a miss when nothing was', longestQuiet.finish === 'no-answer', longestQuiet);
}

console.log('on hold');
{
  const listen = newListen(0);
  listenFrame(listen, true, 100, WAIT, STALL);
  listenFrame(listen, false, 200, WAIT, STALL); // quiet starts at 200
  resumeListen(listen, 60_000); // a minute on hold
  check('time on hold moves the start', listen.startedAt === 60_000, listen);
  check('...and the quiet', listen.silentSince === 60_200, listen);
  const c = listenFrame(listen, false, 61_000, WAIT, STALL);
  check('so the answer does not end the moment listening picks up again', !c.finish, c);
  const before = newListen(0);
  resumeListen(before, 1000);
  check('quiet not yet started stays unstarted', before.silentSince === null, before);
}

console.log('finishing');
check('Submit tapped at once is a miss', finishOutcome('answered', MIN_ANSWER_MS - 1) === 'no-answer');
check('Submit after half a second is an answer', finishOutcome('answered', MIN_ANSWER_MS + 1) === 'answered');
check('a miss stays a miss', finishOutcome('no-answer', 5000) === 'no-answer');

console.log('after a recording');
check('no sound recorded: ask again', afterListen({ kind: 'empty-recording' }, 'hands-free') === 'ask-again');
check('file refused (400): ask again', afterListen({ kind: 'refused', status: 400 }, 'hands-free') === 'ask-again');
check('rate limited: speech is down', afterListen({ kind: 'refused', status: 429 }, 'hands-free') === 'speech-down');
check('no response: speech is down', afterListen({ kind: 'refused' }, 'hands-free') === 'speech-down');
check('nothing heard: ask again', afterListen({ kind: 'heard', text: '  ', saidSubmit: false }, 'hands-free') === 'ask-again');
check('only "Submit" heard: grade it', afterListen({ kind: 'heard', text: '', saidSubmit: true }, 'hands-free') === 'grade');
check('heard: grade', afterListen({ kind: 'heard', text: "Man's chief end", saidSubmit: false }, 'hands-free') === 'grade');
check('heard, with Speak and edit: edit', afterListen({ kind: 'heard', text: "Man's chief end", saidSubmit: false }, 'review') === 'edit');
check('only "Submit", with Speak and edit: grade (nothing to edit)', afterListen({ kind: 'heard', text: '', saidSubmit: true }, 'review') === 'grade');

console.log('misses');
check('first miss: ask again', afterMiss(1) === 'ask-again');
check('second miss: offer typing', afterMiss(2) === 'offer-typing');

console.log('opening a question');
check('spoken answers read the question first', !opensTyped('hands-free', true, false));
check('Type opens the box', opensTyped('type', true, false));
check('no mic opens the box', opensTyped('hands-free', false, false));
check('speech down opens the box', opensTyped('review', true, true));

console.log('buttons');
check('skip while listening', canSkip('listening', false));
check('no skip once the listen has finished', !canSkip('capturing', true));
check('no skip while transcribing', !canSkip('transcribing', false));
check('no skip on a result', !canSkip('result', false));
check('skip while editing', canSkip('editing', false));
check('restart while asking', canRestart('asking'));
check('no restart while transcribing', !canRestart('transcribing'));
check('Submit while listening ends the listen', primaryAction('stalled', 0) === 'finish-listen');
check('Submit on the edit screen submits', primaryAction('editing', 0) === 'submit-draft');
check('Next straight after a result does nothing', primaryAction('result', NEXT_AFTER_RESULT_MS - 1) === null);
check('Next a moment after a result moves on', primaryAction('result', NEXT_AFTER_RESULT_MS + 1) === 'next');
check('nothing while the question is read', primaryAction('asking', 0) === null);

if (failures) {
  console.log(`\n${failures} failed`);
  process.exit(1);
}
console.log('\nall hands-free checks passed');
