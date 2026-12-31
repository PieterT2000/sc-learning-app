/**
 * Syncing progress between devices with a sync code and no account (Settings > Sync across devices).
 *
 * The code makes two things, both on the device: the id its copy is stored under, and the key it is encrypted with.
 * Neither the code nor the key is ever sent, so the server can't read what it keeps. A sync fetches the copy, merges
 * it into this device's progress and sends the result back. Learning options are not synced.
 *
 * The code also makes a third value, which proves who owns a username (lib/myProfile.ts).
 */
import { exportProgress, importProgress, parseProgressFile, type ProgressFile } from './progressFile';
import { dropOldChips } from './progressStore';
import { SUPPORT_EMAIL } from './support';
import { MAX_COPY } from './syncStore';

const STORAGE_KEY = 'catechesis-sync-v1';
/** Sent to the page when a sync brings in progress from another device. */
export const SYNCED_EVENT = 'catechesis-synced';

export interface SyncState {
  /** 16 characters, without dashes. */
  code: string;
  /** This device has seen the copy: if it is missing later, it was deleted on purpose. */
  joined: boolean;
  lastAt?: string;
  /** Why the last sync failed, in words fit to show. */
  error?: string;
  /** The copy is to be deleted, as soon as there is a connection. */
  deleting?: boolean;
}
/** Sync is off here because the copy was deleted on another device. */
interface Ended {
  ended: true;
}

// --- what this device knows ---------------------------------------------------

const listeners = new Set<() => void>();

/** The stored state as text: a steady value for React to compare. Empty when sync is off. */
export function syncSnapshot(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function onSyncChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const read = (): Partial<SyncState & Ended> => JSON.parse(syncSnapshot() || '{}');

/** Sync's state on this device, or null when it is off. */
export function syncState(): SyncState | null {
  const s = read();
  return s.code ? (s as SyncState) : null;
}

export const syncEnded = () => !!read().ended;

/** False if the browser won't keep it (blocked storage). */
function save(s: SyncState | Ended | null): boolean {
  try {
    if (s) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    return false;
  }
  listeners.forEach((l) => l());
  return true;
}

// --- the code -------------------------------------------------------------------

// No I, L, O or U, which are misread as other characters.
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => LETTERS[b % 32]).join('');

/** A typed code as it was given out, however it was spaced or cased; null if it can't be one. */
export function tidyCode(typed: string): string | null {
  const code = typed.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return code.length === 16 && [...code].every((c) => LETTERS.includes(c)) ? code : null;
}

export const showCode = (code: string) => code.match(/.{4}/g)!.join('-');

const bytes = (s: string) => new TextEncoder().encode(s);
const base = (code: string) => crypto.subtle.importKey('raw', bytes(code), 'HKDF', false, ['deriveBits', 'deriveKey']);
const from = (info: string) => ({ name: 'HKDF', hash: 'SHA-256', salt: bytes('catechesis-sync'), info: bytes(info) });
const derivedId = async (code: string, info: string) =>
  Array.from(new Uint8Array(await crypto.subtle.deriveBits(from(info), await base(code), 256)), (b) => b.toString(16).padStart(2, '0')).join('');

async function secrets(code: string): Promise<{ id: string; key: CryptoKey }> {
  const key = await crypto.subtle.deriveKey(from('key'), await base(code), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { id: await derivedId(code, 'id'), key };
}

/** Proves who owns a username. Not the id of the copy, so the server's records don't say which copy is whose. */
export const profileId = (code: string) => derivedId(code, 'profile');

// --- the copy -------------------------------------------------------------------

class SyncError extends Error {}
const OUTDATED = 'This app is out of date. Close it and open it again to sync.';
// The first byte of a copy. A change to what follows it needs a new number, so older versions stop instead of overwriting.
const FORMAT = 1;

const through = async (bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

export async function seal(file: ProgressFile, key: CryptoKey): Promise<string> {
  const plain = await through(new TextEncoder().encode(JSON.stringify(file)), new CompressionStream('gzip'));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
  let text = String.fromCharCode(FORMAT, ...iv);
  // In pieces: a call can't take a hundred thousand arguments.
  for (let i = 0; i < sealed.length; i += 8192) text += String.fromCharCode(...sealed.subarray(i, i + 8192));
  return btoa(text);
}

export async function unseal(data: string, key: CryptoKey): Promise<ProgressFile> {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  if (bytes[0] !== FORMAT) throw new SyncError(OUTDATED);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(1, 13) }, key, bytes.subarray(13));
  const text = new TextDecoder().decode(await through(new Uint8Array(plain), new DecompressionStream('gzip')));
  try {
    return parseProgressFile(text);
  } catch {
    throw new SyncError(OUTDATED); // it was sealed by the app, so only another version's format can fail
  }
}

/** This device's progress, sealed. If it is too big to send, the oldest word chips are left out of the copy. */
async function sealProgress(key: CryptoKey): Promise<string> {
  const file = exportProgress(); // read afresh from storage, so changing it changes nothing on the device
  for (;;) {
    const data = await seal(file, key);
    if (data.length <= MAX_COPY) return data;
    if (!dropOldChips(file.progress)) throw new SyncError('Your progress is too big to sync.');
  }
}

async function call(method: 'POST' | 'PUT' | 'DELETE', id: string, body?: string, version?: number, path = '/api/sync'): Promise<Response> {
  const res = await fetch(path, {
    method,
    headers: { Authorization: `Bearer ${id}`, ...(version !== undefined && { 'X-Copy-Version': String(version) }) },
    body,
    signal: AbortSignal.timeout(20_000),
  }).catch(() => {
    throw new SyncError('No connection. It will sync next time you are online.');
  });
  if (res.ok || res.status === 404 || res.status === 409) return res;
  throw new SyncError(res.status === 507 ? `Sync has no room for new codes at the moment. Please tell us at ${SUPPORT_EMAIL}.` : 'Sync isn’t working at the moment. It will try again later.');
}

const canSync = () => typeof CompressionStream !== 'undefined' && !!globalThis.crypto?.subtle;
const words = (e: unknown) => {
  if (!canSync()) return 'This browser is too old to sync. Update it and try again.';
  if (e instanceof SyncError) return e.message;
  console.error('sync failed:', e);
  return 'Sync isn’t working at the moment. It will try again later.';
};

/** The progress and sessions alone, to tell whether two copies differ. */
const content = ({ progress, sessions }: ProgressFile) => JSON.stringify([progress, sessions]);

async function sync(): Promise<void> {
  const start = syncState();
  if (!start) return;
  // Sync may be turned off, reset or given another code while waiting for the server: then stop, changing nothing.
  const current = () => {
    const s = syncState();
    return s?.code === start.code && !!s.deleting === !!start.deleting ? s : null;
  };
  try {
    const { id, key } = await secrets(start.code);
    if (start.deleting) {
      await call('DELETE', await profileId(start.code), undefined, undefined, '/api/profile');
      await call('DELETE', id);
      if (current()) save(null);
      return;
    }
    // Another device may save in between, so try a few times.
    for (let tries = 0; tries < 5; tries++) {
      const res = await call('POST', id);
      let version = 0;
      let theirs = '';
      if (res.status === 404) {
        const s = current();
        if (!s) return;
        // Deleted on another device. Sending this device's progress would undo that.
        if (s.joined) return void save({ ended: true });
      } else {
        version = Number(res.headers.get('X-Copy-Version'));
        const file = await unseal(await res.text(), key);
        const s = current();
        if (!s) return;
        theirs = content(file);
        const before = content(exportProgress());
        importProgress(file, 'merge');
        if (!s.joined) save({ ...s, joined: true });
        if (content(exportProgress()) !== before) window.dispatchEvent(new Event(SYNCED_EVENT));
      }
      if (content(exportProgress()) !== theirs) {
        const data = await sealProgress(key);
        if (!current()) return;
        if ((await call('PUT', id, data, version)).status === 409) continue;
      }
      if (current()) save({ code: start.code, joined: true, lastAt: new Date().toISOString() });
      return;
    }
    throw new SyncError('Another device is syncing. It will try again later.');
  } catch (e) {
    const s = current();
    if (s) save({ ...s, error: words(e) });
  }
}

let last: Promise<void> = Promise.resolve();
let waiting = false;

/** Syncs now, if sync is on; never throws. One at a time, and a call made while one waits its turn joins it. */
export function syncNow(): Promise<void> {
  if (!syncSnapshot() || waiting) return last;
  waiting = true;
  last = last.then(() => {
    waiting = false;
    return sync();
  });
  return last;
}

// --- what the Settings row does ---------------------------------------------------

const BLOCKED = 'This browser is not saving anything for this site, so sync can’t be turned on.';

/** Turns sync on with a new code (one made already, if a username was chosen with it). Returns what went wrong, if anything. */
export async function turnOnSync(code = newCode()): Promise<string | null> {
  if (!canSync()) return words(null);
  if (!save({ code, joined: false })) return BLOCKED;
  await syncNow();
  return null;
}

/** Joins with a code from another device. Returns what went wrong, if anything; then nothing here has changed. */
export async function joinSync(typed: string): Promise<string | null> {
  const code = tidyCode(typed);
  if (!code) return 'That isn’t a sync code. It has 16 letters and numbers.';
  try {
    const { id, key } = await secrets(code);
    const res = await call('POST', id);
    if (res.status === 404) return 'No progress found for that code.';
    await unseal(await res.text(), key);
  } catch (e) {
    return e instanceof SyncError && e.message.startsWith('No connection') ? 'No connection. Try again when you are online.' : words(e);
  }
  if (!save({ code, joined: true })) return BLOCKED;
  await syncNow();
  return null;
}

/** Stops syncing here. The copy, and other devices, carry on. */
export const turnOffSync = () => void save(null);

/** Deletes the copy and the username, so every device stops syncing; each keeps its own progress. Waits for a connection if there is none. */
export function deleteSyncedCopy(): Promise<void> {
  const s = syncState();
  if (!s) return Promise.resolve();
  save({ code: s.code, joined: s.joined, deleting: true });
  return syncNow();
}
