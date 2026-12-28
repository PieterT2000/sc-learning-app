/**
 * Checks for which speech-to-text service is tried and when (chain.ts), with
 * fake services. Run with:
 *
 *   npm run test:stt
 */
import assert from 'node:assert/strict';
import {
  createCooldown,
  DEFAULT_ANSWER_CHAIN,
  failureStatus,
  parseChain,
  runChain,
} from './chain';
import type { ProviderId, ProviderResult } from './providers';

const KNOWN: ProviderId[] = ['openai-gpt-4o-transcribe', 'openai-whisper-1', 'openai-gpt-transcribe', 'openai-gpt-4o-mini-transcribe'];

// --- parseChain: a comma list from the environment ---------------------------
assert.deepEqual(parseChain(undefined, KNOWN, DEFAULT_ANSWER_CHAIN), DEFAULT_ANSWER_CHAIN);
assert.deepEqual(parseChain('', KNOWN, DEFAULT_ANSWER_CHAIN), DEFAULT_ANSWER_CHAIN);
assert.deepEqual(parseChain('openai-gpt-4o-transcribe', KNOWN, DEFAULT_ANSWER_CHAIN), ['openai-gpt-4o-transcribe']);
assert.deepEqual(
  parseChain(' openai-gpt-4o-transcribe , openai-gpt-transcribe ', KNOWN, DEFAULT_ANSWER_CHAIN),
  ['openai-gpt-4o-transcribe', 'openai-gpt-transcribe'],
  'spaces are ignored and the order is kept'
);
assert.deepEqual(
  parseChain('nonsense,openai-whisper-1', KNOWN, DEFAULT_ANSWER_CHAIN),
  ['openai-whisper-1'],
  'unknown names are dropped'
);
assert.deepEqual(parseChain('nonsense', KNOWN, DEFAULT_ANSWER_CHAIN), DEFAULT_ANSWER_CHAIN, 'nothing usable gives the default');

// --- runChain -----------------------------------------------------------------
const ok = (id: ProviderId, text = 'hello'): ProviderResult => ({ id, text, ms: 10 });
const fail = (id: ProviderId, status?: number): ProviderResult => ({ id, text: '', ms: 10, error: `${status}: nope`, status });

async function chain(
  ids: ProviderId[],
  behaviour: Partial<Record<ProviderId, ProviderResult>>,
  configured: ProviderId[] = KNOWN
) {
  const called: ProviderId[] = [];
  const outcome = await runChain(
    ids,
    (id) => configured.includes(id),
    async (id) => {
      called.push(id);
      return behaviour[id] ?? ok(id);
    }
  );
  return { called, outcome };
}

(async () => {
  // The first service that answers wins, and the rest are never called (so never paid for).
  {
    const { called, outcome } = await chain(['openai-gpt-transcribe', 'openai-gpt-4o-transcribe'], {});
    assert.deepEqual(called, ['openai-gpt-transcribe']);
    assert.equal(outcome.answered?.id, 'openai-gpt-transcribe');
    assert.equal(outcome.failed.length, 0);
  }

  // A rate limit, a server error or a timeout moves on to the next service.
  for (const status of [429, 500, 503, undefined]) {
    const { called, outcome } = await chain(['openai-gpt-transcribe', 'openai-gpt-4o-transcribe'], {
      'openai-gpt-transcribe': fail('openai-gpt-transcribe', status),
    });
    assert.deepEqual(called, ['openai-gpt-transcribe', 'openai-gpt-4o-transcribe'], `status ${status}`);
    assert.equal(outcome.answered?.id, 'openai-gpt-4o-transcribe');
    assert.deepEqual(outcome.failed.map((f) => f.id), ['openai-gpt-transcribe']);
  }

  // Hearing nothing (silence) is an answer, not a failure: it must not cost a second request.
  {
    const { called, outcome } = await chain(['openai-gpt-transcribe', 'openai-gpt-4o-transcribe'], {
      'openai-gpt-transcribe': ok('openai-gpt-transcribe', ''),
    });
    assert.deepEqual(called, ['openai-gpt-transcribe']);
    assert.equal(outcome.answered?.text, '');
  }

  // A service with no key is skipped without being called.
  {
    const { called, outcome } = await chain(['openai-gpt-transcribe', 'openai-gpt-4o-transcribe'], {}, ['openai-gpt-4o-transcribe']);
    assert.deepEqual(called, ['openai-gpt-4o-transcribe']);
    assert.equal(outcome.answered?.id, 'openai-gpt-4o-transcribe');
  }

  // Every service failing: nothing answered, and every failure is reported in order.
  {
    const { called, outcome } = await chain(['openai-gpt-transcribe', 'openai-gpt-4o-transcribe'], {
      'openai-gpt-transcribe': fail('openai-gpt-transcribe', 500),
      'openai-gpt-4o-transcribe': fail('openai-gpt-4o-transcribe', 429),
    });
    assert.deepEqual(called, ['openai-gpt-transcribe', 'openai-gpt-4o-transcribe']);
    assert.equal(outcome.answered, null);
    assert.deepEqual(outcome.failed.map((f) => f.id), ['openai-gpt-transcribe', 'openai-gpt-4o-transcribe']);
  }

  // Nothing configured at all: nothing is called.
  {
    const { called, outcome } = await chain(['openai-gpt-transcribe', 'openai-gpt-4o-transcribe'], {}, []);
    assert.deepEqual(called, []);
    assert.equal(outcome.answered, null);
    assert.equal(outcome.failed.length, 0);
  }

  // --- cooldown: a service that was just rate limited goes to the back of the line ---
  {
    let t = 0;
    const cool = createCooldown(1000, () => t);
    const ids: ProviderId[] = ['openai-whisper-1', 'openai-gpt-4o-mini-transcribe'];
    const run = (called: ProviderId[], behaviour: Partial<Record<ProviderId, ProviderResult>>) => async (id: ProviderId) => {
      called.push(id);
      return behaviour[id] ?? ok(id);
    };
    const always = () => true;

    // The first request finds out the hard way, and marks the service.
    let called: ProviderId[] = [];
    let outcome = await runChain(ids, always, run(called, { 'openai-whisper-1': fail('openai-whisper-1', 429) }), cool);
    assert.deepEqual(called, ['openai-whisper-1', 'openai-gpt-4o-mini-transcribe']);
    assert.equal(outcome.answered?.id, 'openai-gpt-4o-mini-transcribe');

    // The next one doesn't wait for the same refusal: the other service goes first.
    called = [];
    t = 500;
    outcome = await runChain(ids, always, run(called, { 'openai-whisper-1': fail('openai-whisper-1', 429) }), cool);
    assert.deepEqual(called, ['openai-gpt-4o-mini-transcribe']);
    assert.equal(outcome.failed.length, 0);

    // A cooling service is still the last resort when the others fail.
    called = [];
    outcome = await runChain(ids, always, run(called, { 'openai-gpt-4o-mini-transcribe': fail('openai-gpt-4o-mini-transcribe', 500) }), cool);
    assert.deepEqual(called, ['openai-gpt-4o-mini-transcribe', 'openai-whisper-1']);
    assert.equal(outcome.answered?.id, 'openai-whisper-1');

    // After the cooldown it goes first again.
    called = [];
    t = 2000;
    await runChain(ids, always, run(called, {}), cool);
    assert.deepEqual(called, ['openai-whisper-1']);

    // Only a rate limit starts a cooldown, not an error or a timeout.
    const cool2 = createCooldown(1000, () => t);
    await runChain(ids, always, run([], { 'openai-whisper-1': fail('openai-whisper-1', 500) }), cool2);
    assert.equal(cool2.cooling('openai-whisper-1'), false);
    await runChain(ids, always, run([], { 'openai-whisper-1': fail('openai-whisper-1', undefined) }), cool2);
    assert.equal(cool2.cooling('openai-whisper-1'), false);
  }

  // --- failureStatus: what the app is told -------------------------------------
  assert.equal(failureStatus([]), 500, 'nothing set up');
  assert.equal(failureStatus([fail('openai-gpt-4o-transcribe', 429)]), 429);
  assert.equal(failureStatus([fail('openai-gpt-transcribe', 429), fail('openai-gpt-4o-transcribe', 429)]), 429, 'all rate limited');
  assert.equal(failureStatus([fail('openai-gpt-transcribe', 500), fail('openai-gpt-4o-transcribe', 429)]), 502, 'mixed');
  assert.equal(failureStatus([fail('openai-gpt-transcribe', undefined)]), 502, 'a timeout');
  const bad = (id: ProviderId, error: string): ProviderResult => ({ ...fail(id, 400), error });
  assert.equal(failureStatus([bad('openai-gpt-transcribe', '400: Invalid file format.'), bad('openai-gpt-4o-transcribe', '400: could not process file - is it a valid media file?')]), 400, 'every service refused the recording');
  assert.equal(failureStatus([bad('openai-gpt-transcribe', "400: Invalid value for 'response_format'"), bad('openai-gpt-4o-transcribe', '400: model_decommissioned')]), 502, 'a set-up problem is not a bad recording');
  assert.equal(failureStatus([fail('openai-gpt-transcribe', 400), fail('openai-gpt-4o-transcribe', 500)]), 502, 'refused by one, down at the other');

  console.log('all speech-to-text checks passed');
})();
