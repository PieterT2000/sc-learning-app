/** Self-test for the API limits: `npm run test:guard`. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { SPEND_SQL, billingMonth } from './voiceAllowance';
import { LIMITS, callerKey, createLimiter, sameSite } from './apiGuard';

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

// Cloudflare's rate limiter has its own copy of the minute limits.
const wrangler = readFileSync('wrangler.jsonc', 'utf8');
for (const [route, { perMinute }] of Object.entries(LIMITS)) {
  const found = wrangler.match(new RegExp(`"LIMIT_${route.toUpperCase()}".*?"limit": (\\d+), "period": 60`));
  assert.equal(Number(found?.[1]), perMinute, `the ${route} limit in wrangler.jsonc matches LIMITS`);
}

// The reading voice's monthly total, run against the real table.
const db = new DatabaseSync(':memory:');
db.exec(readFileSync('migrations/0001_voice_usage.sql', 'utf8'));
const spend = (month: string, chars: number) => db.prepare(SPEND_SQL).get(month, chars, 100) !== undefined;
assert.equal(spend('2027-01', 60), true);
assert.equal(spend('2027-01', 41), false, 'refused when it would pass the limit');
assert.equal(spend('2027-01', 40), true, 'a refused clip is not counted, so exactly the limit still fits');
assert.equal(spend('2027-01', 1), false);
assert.equal(spend('2027-02', 1), true, 'a new month starts afresh');
assert.equal(billingMonth(new Date('2027-02-01T07:59:00Z')), '2027-01', 'still January where Google bills');
assert.equal(billingMonth(new Date('2027-02-01T08:01:00Z')), '2027-02');

console.log('all API limit checks passed');
