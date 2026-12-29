/**
 * Self-test for sync: `npm run test:sync`. Two or more devices, each with its own storage, sync through the real SQL
 * run on an in-memory database.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { gzipSync } from 'node:zlib';
import { catechism, inCatechism, setCatechism } from './catechism';
import { deleteSyncedCopy, joinSync, newCode, showCode, syncEnded, syncNow, syncState, tidyCode, turnOffSync, turnOnSync } from './sync';
import { deleteCopy, MAX_COPY, readCopy, validData, validId, writeCopy, type Db } from './syncStore';
import { loadProgress, questionMark, recordAnswer, resetProgress, saveProgress } from './progressStore';
import { beginSession, clearSessions, endSession, loadSessions } from './sessionStore';
import { exportProgress, mergeProgress, mergeSessions } from './progressFile';

// --- devices --------------------------------------------------------------------

type Device = Map<string, string>;
let here: Device = new Map();
const target = new EventTarget();
(globalThis as unknown as { window: unknown }).window = Object.assign(target, {
  localStorage: {
    getItem: (k: string) => here.get(k) ?? null,
    setItem: (k: string, v: string) => void here.set(k, v),
    removeItem: (k: string) => void here.delete(k),
  },
});
const on = <T>(d: Device, run: () => T): T => ((here = d), run());
const mark = (d: Device, q: number) => on(d, () => questionMark(loadProgress(), q));

// --- the server -------------------------------------------------------------------

const sqlite = new DatabaseSync(':memory:');
sqlite.exec(readFileSync('migrations/0002_sync_copies.sql', 'utf8'));
let size = 0;
const db: Db = {
  prepare: (sql) => ({
    bind: (...v) => ({ all: async () => ({ results: sqlite.prepare(sql).all(...(v as string[])) as Record<string, unknown>[], meta: { size_after: size } }) }),
  }),
};
let online = true;
let requests: string[] = [];
let beforeWrite: (() => Promise<void>) | null = null;
globalThis.fetch = (async (_: string, init: { method: string; headers: Record<string, string>; body?: string }) => {
  requests.push(JSON.stringify(init));
  if (!online) throw new TypeError('Failed to fetch');
  const id = init.headers.Authorization.replace('Bearer ', '');
  assert.ok(validId(id));
  if (init.method === 'DELETE') return await deleteCopy(db, id), new Response(null, { status: 204 });
  if (init.method === 'POST') {
    const copy = await readCopy(db, id);
    return copy ? new Response(copy.data, { headers: { 'X-Copy-Version': String(copy.version) } }) : new Response(null, { status: 404 });
  }
  const interrupt = beforeWrite;
  beforeWrite = null;
  await interrupt?.();
  assert.ok(validData(init.body!));
  const v = await writeCopy(db, id, init.body!, Number(init.headers['X-Copy-Version']));
  return v === 'conflict' ? new Response(null, { status: 409 }) : v === 'full' ? new Response(null, { status: 507 }) : new Response(null, { headers: { 'X-Copy-Version': String(v) } });
}) as unknown as typeof fetch;
const copies = () => (sqlite.prepare('SELECT count(*) AS n FROM sync_copies').get() as { n: number }).n;

/** A copy as sealed before the Larger Catechism: format 1, the Shorter's file alone. */
async function sealOld(file: object, code: string): Promise<string> {
  const bytes = (s: string) => new TextEncoder().encode(s);
  const base = await crypto.subtle.importKey('raw', bytes(code), 'HKDF', false, ['deriveKey']);
  const how = { name: 'HKDF', hash: 'SHA-256', salt: bytes('catechesis-sync'), info: bytes('key') };
  const key = await crypto.subtle.deriveKey(how, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new Uint8Array(gzipSync(JSON.stringify(file))));
  return Buffer.concat([Buffer.from([1]), iv, Buffer.from(sealed)]).toString('base64');
}

async function main() {
  // The code.
  const code = newCode();
  assert.equal(tidyCode(showCode(code)), code);
  assert.equal(tidyCode(` ${showCode(code).toLowerCase().replace(/-/g, ' ')} `), code, 'case, spaces and dashes are ignored');
  assert.equal(tidyCode('O0Il-1111-2222-3333'), '0011111122223333', 'misread letters are put right');
  assert.equal(tidyCode('K7QM-2XHD-9RTP'), null, 'too short');
  assert.equal(tidyCode('UUUU-2XHD-9RTP-W4NB'), null, 'U is never used');
  assert.notEqual(newCode(), newCode());

  // Two devices, each with progress of its own, end up the same.
  const phone: Device = new Map();
  const laptop: Device = new Map();
  on(phone, () => recordAnswer(1, 'gold', [{ op: 0, word: 'glorify' }]));
  on(laptop, () => recordAnswer(2, 'silver'));
  assert.equal(await on(phone, turnOnSync), null);
  const shared = on(phone, () => syncState()!.code);
  assert.ok(on(phone, () => syncState()!.lastAt));
  assert.equal(await on(laptop, () => joinSync(showCode(shared))), null);
  assert.equal(mark(laptop, 1), 'gold');
  await on(phone, syncNow);
  assert.equal(mark(phone, 2), 'silver');
  assert.deepEqual(on(phone, loadProgress), on(laptop, loadProgress));

  // Nothing readable leaves the device.
  const sent = requests.join();
  assert.ok(!sent.includes(shared) && !sent.includes(showCode(shared)), 'the code is never sent');
  assert.ok(!sent.includes('glorify') && !sent.includes('gold') && !sent.includes('questions'), 'progress is sent encrypted');

  // Syncing again with nothing new doesn't write, or count anything twice.
  await on(laptop, syncNow);
  await on(phone, syncNow);
  requests = [];
  const before = on(phone, loadProgress);
  await on(phone, syncNow);
  assert.equal(requests.length, 1, 'only a read');
  assert.deepEqual(on(phone, loadProgress), before);

  // Another device writes between the read and the write: neither loses anything.
  on(phone, () => recordAnswer(3, 'bronze'));
  on(laptop, () => recordAnswer(4, 'gold'));
  const tablet: Device = new Map();
  assert.equal(await on(tablet, () => joinSync(shared)), null);
  on(tablet, () => recordAnswer(5, 'gold'));
  const id = JSON.parse(requests[0]).headers.Authorization.replace('Bearer ', '') as string;
  beforeWrite = async () => {
    // As if the copy were saved by another device just now.
    const c = (await readCopy(db, id))!;
    assert.equal(typeof (await writeCopy(db, id, c.data, c.version)), 'number');
  };
  requests = [];
  await on(phone, syncNow);
  assert.equal(requests.length, 4, 'read, refused, read again, written');
  assert.equal(on(phone, () => syncState()!.error), undefined);
  await on(tablet, syncNow);
  await on(laptop, syncNow);
  for (const [q, m] of [[1, 'gold'], [2, 'silver'], [3, 'bronze'], [4, 'gold'], [5, 'gold']] as const) assert.equal(mark(laptop, q), m);

  // Wrong codes change nothing.
  const stranger: Device = new Map();
  assert.equal(await on(stranger, () => joinSync(newCode())), 'No progress found for that code.');
  assert.match((await on(stranger, () => joinSync('hello')))!, /isn’t a sync code/);
  assert.equal(stranger.size, 0);

  // Offline: practice goes on, and it catches up.
  online = false;
  on(phone, () => recordAnswer(6, 'gold'));
  await on(phone, syncNow);
  assert.match(on(phone, () => syncState()!.error)!, /No connection/);
  assert.match((await on(stranger, () => joinSync(shared)))!, /No connection/);
  online = true;
  await on(phone, syncNow);
  assert.equal(on(phone, () => syncState()!.error), undefined);
  await on(laptop, syncNow);
  assert.equal(mark(laptop, 6), 'gold');

  // A copy in a newer format is left alone.
  const good = (await readCopy(db, id))!;
  sqlite.prepare('UPDATE sync_copies SET data = ? WHERE id = ?').run(btoa('\x03something newer'), id);
  await on(phone, syncNow);
  assert.match(on(phone, () => syncState()!.error)!, /out of date/);
  assert.equal((await readCopy(db, id))!.data, btoa('\x03something newer'), 'not overwritten');
  sqlite.prepare('UPDATE sync_copies SET data = ? WHERE id = ?').run(good.data, id);
  // Only the right code opens a copy.
  const other: Device = new Map();
  await on(other, turnOnSync);
  const otherId = (sqlite.prepare('SELECT id FROM sync_copies WHERE id != ?').get(id) as { id: string }).id;
  sqlite.prepare('UPDATE sync_copies SET data = ? WHERE id = ?').run(good.data, otherId);
  console.error = () => {};
  await on(other, syncNow);
  assert.ok(on(other, () => syncState()!.error));
  assert.equal(mark(other, 1), 'new');
  await on(other, deleteSyncedCopy);
  assert.equal(copies(), 1);

  // Turning off here leaves the copy for the others.
  on(tablet, turnOffSync);
  assert.equal(on(tablet, syncState), null);
  assert.equal(copies(), 1);

  // Reset on the phone while offline, with a sync under way: the copy goes once online, and nothing comes back.
  const underway = on(phone, syncNow);
  on(phone, () => {
    void deleteSyncedCopy();
    resetProgress();
    clearSessions();
  });
  online = false;
  await underway;
  await on(phone, syncNow);
  assert.equal(on(phone, () => syncState()?.deleting), true);
  assert.equal(copies(), 1);
  on(phone, () => recordAnswer(9, 'gold'));
  online = true;
  await on(phone, syncNow);
  assert.equal(copies(), 0);
  assert.equal(on(phone, syncState), null);
  assert.equal(mark(phone, 1), 'new', 'the reset stands');
  // The laptop finds the copy gone: it keeps its progress, turns sync off and doesn't upload it again.
  await on(laptop, syncNow);
  assert.equal(on(laptop, syncState), null);
  assert.equal(on(laptop, syncEnded), true);
  assert.equal(mark(laptop, 1), 'gold');
  assert.equal(copies(), 0);

  // One code covers both catechisms, whichever each device is showing.
  const a: Device = new Map();
  const b: Device = new Map();
  on(a, () => (recordAnswer(1, 'gold'), inCatechism('larger', () => (recordAnswer(1, 'bronze'), recordAnswer(196, 'silver')))));
  assert.equal(await on(a, turnOnSync), null);
  const both = on(a, () => syncState()!.code);
  setCatechism('larger');
  assert.equal(await on(b, () => joinSync(both)), null);
  assert.equal(on(b, () => syncState()!.error), undefined);
  assert.equal(mark(b, 1), 'bronze');
  assert.equal(mark(b, 196), 'silver');
  assert.equal(inCatechism('shorter', () => mark(b, 1)), 'gold');
  // Switched while a sync is waiting for the server: each catechism's progress still goes to its own place.
  on(b, () => recordAnswer(2, 'gold'));
  const switching = on(b, syncNow);
  setCatechism('shorter');
  await switching;
  await on(a, syncNow);
  assert.equal(mark(a, 2), 'new');
  assert.equal(inCatechism('larger', () => mark(a, 2)), 'gold');
  assert.equal(catechism, 'shorter', 'a sync leaves the catechism on show alone');

  // A copy from before the Larger Catechism is read as the Shorter's, and the Larger's progress is added to it.
  const bothId = (sqlite.prepare('SELECT id FROM sync_copies').get() as { id: string }).id;
  const old = on(new Map(), () => (recordAnswer(7, 'gold'), exportProgress()));
  delete old.catechism;
  sqlite.prepare('UPDATE sync_copies SET data = ? WHERE id = ?').run(await sealOld(old, both), bothId);
  await on(a, syncNow);
  assert.equal(on(a, () => syncState()!.error), undefined);
  assert.equal(mark(a, 7), 'gold');
  assert.equal(inCatechism('larger', () => mark(a, 7)), 'new');
  assert.equal(atob((await readCopy(db, bothId))!.data).charCodeAt(0), 2);
  await on(a, deleteSyncedCopy);
  assert.equal(copies(), 0);

  // Too big to send: the oldest word chips stay on the device but are left out of the copy.
  const heavy: Device = new Map();
  on(heavy, () => {
    const s = loadProgress();
    const chips = () => Array.from({ length: 40 }, () => [0, Math.random().toString(36).slice(2)] as [0, string]);
    s.questions[1] = {
      attempts: 4000,
      best: 'gold',
      last: 'gold',
      lastAt: null,
      history: Array.from({ length: 4000 }, (_, i) => ({ level: 'gold' as const, at: new Date(1e12 + i).toISOString(), chips: chips() })),
    };
    saveProgress(s);
  });
  await on(heavy, turnOnSync);
  assert.equal(on(heavy, () => syncState()!.error), undefined);
  assert.ok((sqlite.prepare('SELECT length(data) AS n FROM sync_copies').get() as { n: number }).n <= MAX_COPY);
  await on(heavy, syncNow);
  assert.ok(on(heavy, () => loadProgress().questions[1].history!.every((h) => h.chips)), 'the device keeps every chip');

  // A nearly full database takes no new copies, but still updates the ones it has.
  size = 450_000_000;
  const late: Device = new Map();
  await on(late, turnOnSync);
  assert.match(on(late, () => syncState()!.error)!, /no room/);
  on(heavy, () => recordAnswer(2, 'gold'));
  await on(heavy, syncNow);
  assert.equal(on(heavy, () => syncState()!.error), undefined);

  // Merging: chips are kept from whichever side has them, and a finished session beats the same one unfinished.
  const chipped = on(new Map(), () => (recordAnswer(1, 'gold', [{ op: 0, word: 'God' }]), loadProgress()));
  const bare = structuredClone(chipped);
  delete bare.questions[1].history![0].chips;
  for (const m of [mergeProgress(chipped, bare), mergeProgress(bare, chipped)]) assert.ok(m.questions[1].history![0].chips);
  on(new Map(), () => {
    beginSession('jump-in', 'Questions 1–6', [1]);
    const open = loadSessions();
    endSession();
    const done = exportProgress().sessions;
    for (const m of [mergeSessions(open, done), mergeSessions(done, open)]) assert.ok(m[0].endedAt);
  });

  console.log('all sync checks passed');
}

main().catch((e) => {
  console.log(e);
  process.exit(1);
});
