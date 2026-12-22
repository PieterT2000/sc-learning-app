/** Self-test for the API limits: `npm run test:guard`. */
import assert from 'node:assert/strict';
import { createLimiter, sameSite } from './apiGuard';

const MIN = 60_000;
const allow = createLimiter({ perMinute: 3, perDay: 5 });
const t = 1_000_000;

assert.equal(allow('a', t), 0);
assert.equal(allow('a', t + 1), 0);
assert.equal(allow('a', t + 2), 0);
assert.equal(allow('a', t + 3), 60, 'fourth call in a minute waits for the minute to end');
assert.equal(allow('b', t + 3), 0, 'each caller counts apart');
assert.equal(allow('a', t + MIN), 0, 'a new minute starts afresh');
assert.equal(allow('a', t + MIN + 1), 0);
assert.ok(allow('a', t + MIN + 2) > 60 * 60, 'past the day limit, waits for the day to end');
assert.ok(allow('a', t + 5 * MIN) > 0, 'refused calls are not counted, but the day limit still holds');

assert.equal(sameSite('https://sc-learning-app.vercel.app', 'sc-learning-app.vercel.app'), true);
assert.equal(sameSite('http://localhost:3000', 'localhost:3000'), true);
assert.equal(sameSite('https://evil.example', 'sc-learning-app.vercel.app'), false);
assert.equal(sameSite(null, 'sc-learning-app.vercel.app'), false, 'no Origin (a script) is refused');
assert.equal(sameSite('null', 'localhost:3000'), false);

console.log('all API limit checks passed');
