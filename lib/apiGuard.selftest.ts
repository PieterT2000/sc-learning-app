/** Self-test for the API limits: `npm run test:guard`. */
import assert from 'node:assert/strict';
import { callerKey, createLimiter, sameSite } from './apiGuard';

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

assert.equal(callerKey('203.0.113.7'), '203.0.113.7');
assert.equal(callerKey('2001:db8:1:2:aaaa::1'), '2001:db8:1:2::/64');
assert.equal(callerKey('2001:0DB8:0001:0002:ffff:1:2:3'), '2001:db8:1:2::/64', 'one /64, written in full');
assert.equal(callerKey('2001:db8::5'), '2001:db8:0:0::/64');
assert.equal(callerKey('::1'), '0:0:0:0::/64');
assert.equal(callerKey('::ffff:203.0.113.7'), '203.0.113.7', 'IPv4 written as IPv6 counts as that IPv4 address');

console.log('all API limit checks passed');
