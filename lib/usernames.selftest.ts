/**
 * Self-test for usernames, the leaderboard and the review page: `npm run test:usernames`. Devices with their own storage
 * call the real routes, which run the real SQL on an in-memory database.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Module from 'node:module';
import { join as path } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// The routes import from '@/', which only the app's own build understands.
const resolver = Module as unknown as { _resolveFilename(request: string, ...rest: unknown[]): string };
const resolve = resolver._resolveFilename;
resolver._resolveFilename = (request, ...rest) => resolve.call(Module, request.startsWith('@/') ? path(process.cwd(), request.slice(2)) : request, ...rest);

// --- the server -------------------------------------------------------------------

const sqlite = new DatabaseSync(':memory:');
for (const m of ['0002_sync_copies', '0003_profiles']) sqlite.exec(readFileSync(`migrations/${m}.sql`, 'utf8'));
const emails: string[] = [];
const env = {
  DB: { prepare: (sql: string) => ({ bind: (...v: string[]) => ({ all: async () => ({ results: sqlite.prepare(sql).all(...v), meta: {} }) }) }) },
  EMAIL: {
    send: async (m: { subject: string }) => {
      emails.push(m.subject);
    },
  },
  ...Object.fromEntries(['SYNC', 'PROFILE', 'REPORT'].map((n) => [`LIMIT_${n}`, { limit: async () => ({ success: true }) }])),
};
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Cloudflare-Workers' }, configurable: true });
(globalThis as Record<symbol, unknown>)[Symbol.for('__cloudflare-context__')] = { env, ctx: {}, cf: {} };
const row = (sql: string, ...v: string[]) => sqlite.prepare(sql).get(...v) as Record<string, unknown> | undefined;

// --- devices ----------------------------------------------------------------------

type Device = Map<string, string>;
let here: Device = new Map();
(globalThis as unknown as { window: unknown }).window = Object.assign(new EventTarget(), {
  localStorage: {
    getItem: (k: string) => here.get(k) ?? null,
    setItem: (k: string, v: string) => void here.set(k, v),
    removeItem: (k: string) => void here.delete(k),
  },
});

async function main() {
  const { NextRequest } = await import('next/server');
  const routes = {
    '/api/sync': await import('../app/api/sync/route'),
    '/api/profile': await import('../app/api/profile/route'),
    '/api/leaderboard': await import('../app/api/leaderboard/route'),
    '/api/leaderboard/report': await import('../app/api/leaderboard/report/route'),
    '/api/admin': await import('../app/api/admin/route'),
  };
  let online = true;
  let ip = 0; // each call from its own address, so the limits (tested in apiGuard.selftest.ts) don't get in the way
  const sent: string[] = [];
  globalThis.fetch = (async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => {
    if (!online) throw new TypeError('Failed to fetch');
    sent.push(`${url} ${JSON.stringify(init)}`);
    ip++;
    const headers = { origin: 'https://catechesis.co.uk', host: 'catechesis.co.uk', 'cf-connecting-ip': `10.0.${ip >> 8}.${ip & 255}`, ...init.headers };
    const route = (routes as unknown as Record<string, Record<string, (req: unknown) => Promise<Response>>>)[url];
    return route[init.method](new NextRequest(`https://catechesis.co.uk${url}`, { method: init.method, headers, body: init.body }));
  }) as unknown as typeof fetch;

  const { chooseUsername, loadBoard, myProfile, myScore, reportName, setOnLeaderboard, weekPoints } = await import('./myProfile');
  const { deleteSyncedCopy, joinSync, profileId, syncNow, syncState, turnOffSync } = await import('./sync');
  const { parseScore, ukWeek } = await import('./leaderboard');
  const { allowedUsername } = await import('./blockedWords');
  const { claim, join, listNames, readBoard, readMe, removeName, report, saveScore, unban } = await import('./profileStore');
  const { signedIn } = await import('./access');
  const { loadProgress, recordAnswer } = await import('./progressStore');
  const db = env.DB as never;
  const on = <T>(d: Device, run: () => T): T => ((here = d), run());
  /** Syncs, then waits for the check of the username that follows. */
  const synced = async (d: Device) => {
    await on(d, syncNow);
    for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 1));
  };

  // Weeks start at midnight on Sunday in the UK, whichever way the clocks are.
  assert.equal(ukWeek(new Date('2026-03-28T23:59:00Z')), '2026-03-22', 'Saturday night, in winter time');
  assert.equal(ukWeek(new Date('2026-03-29T00:00:00Z')), '2026-03-29', 'Sunday, the day the clocks go forward');
  assert.equal(ukWeek(new Date('2026-04-04T22:59:00Z')), '2026-03-29', 'Saturday night, in summer time');
  assert.equal(ukWeek(new Date('2026-04-04T23:00:00Z')), '2026-04-05', 'midnight in the UK is 11 pm UTC');
  assert.equal(ukWeek(new Date('2027-01-01T12:00:00Z')), '2026-12-27', 'over a new year');

  // Points: the best answer to each question this week.
  const answered = (levels: ['gold' | 'silver' | 'bronze' | 'none', string][]) => ({ attempts: 1, best: 'gold' as const, last: 'gold' as const, lastAt: null, history: levels.map(([level, at]) => ({ level, at })) });
  const week = { ...loadProgress(), questions: {
    1: answered([['gold', '2026-04-04T22:00:00Z'], ['bronze', '2026-04-05T09:00:00Z']]), // the Gold was last week
    2: answered([['silver', '2026-04-05T09:00:00Z'], ['gold', '2026-04-06T09:00:00Z'], ['none', '2026-04-06T10:00:00Z']]),
    3: answered([['none', '2026-04-06T10:00:00Z']]),
  } };
  assert.equal(weekPoints(week, new Date('2026-04-07T12:00:00Z')), 4);

  // Names.
  for (const good of ['SteadyLamp', 'Lydia_R', 'Berea17', 'Class_of_99', 'Dickens', 'Essex_Girl', 'Cockburn', 'Scunny', 'Hancock', 'Assurance', 'Peacock7']) assert.ok(allowedUsername(good), good);
  for (const bad of ['FuckYou', 'f_u_c_k', 'sh1tty', 'big_ass', 'xx_dick_xx', 'admin', 'Catechesis_App', 'd1ck', 'n4zi88']) assert.ok(!allowedUsername(bad), bad);

  // Choosing a name turns sync on; a name that is taken doesn't.
  const phone: Device = new Map();
  assert.match((await on(phone, () => chooseUsername('a b')))!, /3 to 20/);
  assert.match((await on(phone, () => chooseUsername('big_ass')))!, /isn’t allowed/);
  assert.equal(on(phone, syncState), null);
  on(phone, () => recordAnswer(1, 'gold'));
  assert.equal(await on(phone, () => chooseUsername('SteadyLamp')), null);
  assert.ok(on(phone, syncState));
  assert.equal(on(phone, myProfile)!.username, 'SteadyLamp');
  const other: Device = new Map();
  assert.equal(await on(other, () => chooseUsername('steadyLAMP')), 'That username is taken.');
  assert.equal(on(other, syncState), null, 'sync stays off');

  // The server can't tell whose copy is whose, and the code is never sent.
  const code = on(phone, () => syncState()!.code);
  const id = await profileId(code);
  assert.ok(!row('SELECT 1 AS n FROM sync_copies WHERE id = ?', id));
  assert.ok(!sent.join().includes(code));

  // Two people ask for one name at the same moment: one gets it.
  const [x, y] = ['1'.repeat(64), '2'.repeat(64)];
  assert.deepEqual((await Promise.all([claim(db, x, 'Berea17'), claim(db, y, 'BEREA17')])).sort(), ['ok', 'taken']);
  assert.equal(await claim(db, y, 'Berea18'), 'ok');

  // Changing it: a first change at any time, then once a week. The old name is free again.
  assert.equal(await on(phone, () => chooseUsername('SteadyLight')), null);
  assert.match((await on(phone, () => chooseUsername('SteadyLantern')))!, /once a week/);
  assert.ok(on(phone, myProfile)!.renameFrom);
  assert.equal(await claim(db, id, 'SteadyLantern', new Date(Date.now() + 8 * 864e5)), 'ok');
  assert.equal(await claim(db, '3'.repeat(64), 'SteadyLight'), 'ok');

  // Another device with the same code gets the name.
  const laptop: Device = new Map();
  await on(laptop, () => joinSync(code));
  await synced(laptop);
  assert.equal(on(laptop, myProfile)!.username, 'SteadyLantern');

  // Joining: the figures arrive, and others see only the month someone joined.
  assert.equal((await on(phone, loadBoard)).top.length, 0);
  assert.equal(await on(phone, () => setOnLeaderboard(true)), null);
  let board = await on(phone, loadBoard);
  assert.deepEqual(board.me, { publicId: board.top[0].publicId, rank: 1, points: 3 });
  assert.match(board.top[0].figures.joined!, /^\d{4}-\d\d$/);
  assert.ok(!JSON.stringify(board).includes(id), 'what proves ownership is never given out');
  assert.equal((await on(other, loadBoard)).me, null, 'anyone can look');
  await on(phone, () => setOnLeaderboard(false));
  await on(phone, () => setOnLeaderboard(true));
  assert.equal(emails.length, 0, 'joining emails nobody');
  // Practice on another device counts after its next sync.
  await synced(laptop);
  on(laptop, () => recordAnswer(2, 'silver'));
  await synced(laptop);
  assert.equal((await on(phone, loadBoard)).me!.points, 5);

  // Scores that can't be true are refused, and so are points for another week.
  const good = on(phone, myScore);
  assert.deepEqual(parseScore({ ...good, extra: 1, figures: { ...good.figures, email: 'x' } }), good, 'only known fields are kept');
  const f = good.figures;
  for (const wrong of [
    { ...good, points: 322 }, { ...good, points: 1.5 }, { ...good, points: -1 }, { ...good, points: f.tried * 3 + 1 }, { ...good, week: 'now' }, null, {},
    ...[{ tried: 108, answers: 200 }, { goldAnswers: f.answers + 1 }, { gold: 2, goldAnswers: 1 }, { goldRun: 50 }, { streak: 5, bestStreak: 4 }, { joined: '<b>' }, { top: { id: 108, times: 1 } }].map((c) => ({ ...good, figures: { ...f, ...c } })),
  ]) assert.equal(parseScore(wrong), null, JSON.stringify(wrong));
  await saveScore(db, id, { ...good, week: '2020-01-05', points: 6 });
  assert.equal((await readBoard(db, id)).me!.points, 5);

  // Places: more points first, then whoever got there first. A new week starts empty.
  const now = new Date();
  for (const [who, points, minutes] of [[x, 5, 2], [y, 9, 1]] as const) {
    const later = new Date(now.getTime() + minutes * 60_000);
    assert.ok(await join(db, who, later));
    await saveScore(db, who, { week: ukWeek(later), points, figures: { ...f, tried: 4, answers: 9 } }, later);
  }
  if (ukWeek(new Date(now.getTime() + 120_000)) === ukWeek(now)) {
    board = await readBoard(db, x);
    assert.deepEqual(board.top.map((r) => [r.rank, r.username, r.points]), [[1, 'Berea18', 9], [2, 'SteadyLantern', 5], [3, 'Berea17', 5]]);
    assert.equal(board.me!.rank, 3);
  }
  const next = await readBoard(db, id, new Date(now.getTime() + 7 * 864e5));
  assert.deepEqual([next.top.length, next.me!.rank, next.me!.points], [0, null, 0]);

  // Reporting: to the top of the list, and emailed three times at most.
  const berea = board.top.find((r) => r.username === 'Berea17')!;
  for (let i = 0; i < 5; i++) assert.ok(await on(other, () => reportName(berea.publicId, 'Berea17')));
  assert.equal(emails.length, 3);
  assert.equal(await report(db, berea.publicId, 'SomeoneElse'), null);
  const [first] = (await listNames(db)).names;
  assert.deepEqual([first.publicId, first.name, first.reports], [berea.publicId, 'Berea17', 5]);

  // Removing: off the leaderboard at once, blocked for everyone, and the person is asked for another.
  const mine = board.top.find((r) => r.username === 'SteadyLantern')!;
  assert.equal(await removeName(db, mine.publicId, 'AnOlderName', false), false, 'a name changed since the list was read is left alone');
  assert.equal(await removeName(db, mine.publicId, 'SteadyLantern', false), true);
  assert.ok(!(await readBoard(db, null)).top.some((r) => r.publicId === mine.publicId));
  assert.equal(row('SELECT figures FROM profiles WHERE id = ?', id)!.figures, null);
  await synced(phone);
  assert.deepEqual([on(phone, myProfile)!.status, on(phone, myProfile)!.public], ['removed', false]);
  assert.ok(on(phone, loadProgress).questions[1], 'progress is untouched');
  assert.equal(await on(phone, () => chooseUsername('steadylantern')), 'That username is taken.');
  assert.equal(await on(phone, () => chooseUsername('NewLamp')), null, 'at once, although the last change was today');
  assert.equal(on(phone, myProfile)!.public, false, 'joining again is a new choice');

  // Banning, and that deleting doesn't lift it.
  assert.equal(await on(phone, () => setOnLeaderboard(true)), null);
  assert.equal(await removeName(db, mine.publicId, 'NewLamp', true), true);
  assert.match((await on(phone, () => chooseUsername('OtherLamp')))!, /can’t have a username/);
  await on(phone, () => setOnLeaderboard(true));
  assert.ok(!(await listNames(db)).names.some((n) => n.publicId === mine.publicId));
  await on(phone, deleteSyncedCopy);
  assert.equal(on(phone, syncState), null);
  assert.equal(on(phone, myProfile), null);
  assert.equal(await claim(db, id, 'OtherLamp'), 'banned');
  assert.equal((await readMe(db, id, new Date(Date.now() - 900 * 864e5)))!.status, 'banned');
  assert.deepEqual((await listNames(db)).banned.map((b) => b.name), ['NewLamp'], 'nor does a year without a sync');
  assert.equal(await unban(db, mine.publicId), true);
  assert.equal(await claim(db, id, 'NewLamp'), 'taken', 'the old name stays blocked');
  assert.equal(await claim(db, id, 'OtherLamp'), 'ok');

  // Deleting the copy deletes the name, once there is a connection. Turning sync off keeps it.
  const tablet: Device = new Map();
  assert.equal(await on(tablet, () => chooseUsername('TabletName')), null);
  const tabletId = await profileId(on(tablet, () => syncState()!.code));
  const tabletCode = on(tablet, () => syncState()!.code);
  on(tablet, turnOffSync);
  assert.equal(on(tablet, myProfile), null);
  assert.ok(await readMe(db, tabletId));
  await on(tablet, () => joinSync(tabletCode));
  await synced(tablet);
  assert.equal(on(tablet, myProfile)!.username, 'TabletName');
  online = false;
  await on(tablet, deleteSyncedCopy);
  assert.ok(await readMe(db, tabletId));
  assert.match((await on(tablet, () => chooseUsername('Another')))!, /still being deleted/);
  online = true;
  await on(tablet, syncNow);
  assert.equal(await readMe(db, tabletId), null);

  // Unused for a year: gone when the next name is chosen.
  await readMe(db, y, new Date(Date.now() - 366 * 864e5));
  await claim(db, '4'.repeat(64), 'Someone');
  assert.equal(await readMe(db, y), null);

  // The review page: only with a token signed by our Access.
  const setup = { team: 'https://team.cloudflareaccess.com', aud: 'our-app' };
  const pair = async () => crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const [ours, theirs] = [await pair(), await pair()];
  const keys = async () => [{ ...(await crypto.subtle.exportKey('jwk', ours.publicKey)), kid: 'k1' }];
  const b64 = (v: string | ArrayBuffer) => Buffer.from(v as string).toString('base64url');
  const seconds = Math.floor(Date.now() / 1000);
  const token = async (claims = {}, key = ours.privateKey, head = {}) => {
    const text = `${b64(JSON.stringify({ alg: 'RS256', kid: 'k1', ...head }))}.${b64(JSON.stringify({ iss: setup.team, aud: ['our-app'], exp: seconds + 60, nbf: seconds, email: 'us@example.com', ...claims }))}`;
    return `${text}.${b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(text)))}`;
  };
  const check = (t: string | null, s: Parameters<typeof signedIn>[1] = setup) => signedIn(t, s, Date.now(), keys);
  assert.equal(await check(await token()), 'us@example.com');
  assert.equal(await check(null), null);
  assert.equal(await check(await token(), { team: undefined, aud: undefined }), null, 'nobody, until Access is set up');
  assert.equal(await check(await token({}, theirs.privateKey)), null, 'signed by someone else');
  assert.equal(await check(await token({ aud: ['another-app'] })), null);
  assert.equal(await check(await token({ iss: 'https://evil.example' })), null);
  assert.equal(await check(await token({ exp: seconds - 1 })), null, 'out of date');
  assert.equal(await check(await token({}, ours.privateKey, { alg: 'none' })), null);
  const good64 = (await token()).split('.');
  assert.equal(await check([good64[0], b64(JSON.stringify({ ...JSON.parse(Buffer.from(good64[1], 'base64url').toString()), email: 'x@evil.example' })), good64[2]].join('.')), null, 'changed after signing');
  const before = (await listNames(db)).names.length;
  for (const body of [{}, { action: 'remove', publicId: berea.publicId, name: 'Berea17' }]) {
    const res = await fetch('/api/admin', { method: 'POST', headers: { 'cf-access-jwt-assertion': 'made.up.token' }, body: JSON.stringify(body) });
    assert.equal(res.status, 403);
    assert.ok(!(await res.text()).includes('Berea17'));
  }
  assert.equal((await listNames(db)).names.length, before);

  console.log('all username checks passed');
  process.exit(0);
}

main().catch((e) => {
  console.log(e);
  process.exit(1);
});
