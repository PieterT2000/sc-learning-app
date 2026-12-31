/**
 * This device's side of usernames and the leaderboard (docs/usernames-plan.md). A username belongs to the sync code, so
 * having one means sync is on. After each sync the server is asked how the username stands, and is sent the week's
 * points and figures if the person is on the leaderboard. A failure there shows nowhere: the next sync tries again.
 */
import { POINTS, ukWeek, type Board, type Me, type Score } from './leaderboard';
import { profileFigures } from './profile';
import { getMarkCounts, loadProgress, type ProgressState } from './progressStore';
import { loadSessions } from './sessionStore';
import { newCode, onSyncChange, profileId, syncState, turnOnSync } from './sync';
import { SUPPORT_EMAIL } from './support';

const STORAGE_KEY = 'catechesis-username-v1';
const HIDDEN_KEY = 'catechesis-hidden-names-v1';

const load = <T>(key: string, empty: T): T => {
  try {
    return (JSON.parse(window.localStorage.getItem(key) ?? 'null') as T) ?? empty;
  } catch {
    return empty;
  }
};
const store = (key: string, value: unknown) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full or blocked: it is asked for again after the next sync
  }
};

// --- what this device knows ---------------------------------------------------

const listeners = new Set<() => void>();
const save = (code: string, me: Me | null) => {
  store(STORAGE_KEY, { code, me });
  listeners.forEach((l) => l());
};

/** Your username and how it stands; null if you have none, or sync is off here. */
export function myProfile(): Me | null {
  const sync = syncState();
  const saved = load<{ code: string; me: Me | null } | null>(STORAGE_KEY, null);
  return sync && !sync.deleting && saved?.code === sync.code ? saved.me : null;
}

/** The same as text: a steady value for React to compare. */
export const myProfileSnapshot = () => JSON.stringify(myProfile());

export function onMyProfileChange(listener: () => void): () => void {
  listeners.add(listener);
  const off = onSyncChange(listener); // turning sync off takes the username away
  return () => {
    listeners.delete(listener);
    off();
  };
}

// --- points and figures -----------------------------------------------------------

/** This week's points: the best answer to each question, Gold 3, Silver 2, Bronze 1. */
export function weekPoints(progress: ProgressState, now = new Date()): number {
  const week = ukWeek(now);
  const recent = now.getTime() - 8 * 24 * 60 * 60_000; // so the week is worked out only for answers that could be in it
  return Object.values(progress.questions).reduce((sum, q) => {
    const points = (q.history ?? []).filter((h) => Date.parse(h.at) > recent && ukWeek(new Date(h.at)) === week).map((h) => POINTS[h.level]);
    return sum + Math.max(0, ...points);
  }, 0);
}

export function myScore(now = new Date()): Score {
  const progress = loadProgress();
  const f = profileFigures(progress, loadSessions(), now);
  const joined = f.joined === null ? null : new Date(f.joined);
  return {
    week: ukWeek(now),
    points: weekPoints(progress, now),
    figures: {
      // Others see only the month.
      joined: joined && `${joined.getFullYear()}-${String(joined.getMonth() + 1).padStart(2, '0')}`,
      answers: f.answers,
      tried: f.tried,
      gold: getMarkCounts(progress).gold,
      goldAnswers: f.goldAnswers,
      goldRun: f.goldRun,
      streak: f.streak,
      bestStreak: f.bestStreak,
      minutes: Math.floor(f.practisedMs / 60_000),
      top: f.top,
    },
  };
}

// --- the server -------------------------------------------------------------------

const WORDS: Record<string, string> = {
  invalid: 'Use 3 to 20 letters, numbers or underscores.',
  'not-allowed': 'That username isn’t allowed. Choose another.',
  taken: 'That username is taken.',
  'too-soon': 'You can change your username once a week.',
  banned: `You can’t have a username. If you think this is a mistake, write to ${SUPPORT_EMAIL}.`,
  offline: 'No connection. Try again when you are online.',
  busy: 'Too many requests. Wait a moment and try again.',
};
const words = (error: string) => WORDS[error] ?? 'That isn’t working at the moment. Try again later.';

const post = (path: string, id: string | null, body: unknown, method = 'POST') =>
  fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(id && { Authorization: `Bearer ${id}` }) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });

type Ask = { username?: string; public?: boolean; score?: Score };

/** One at a time, so an older reply can't replace a newer one. Throws what went wrong as a key of WORDS. */
let last: Promise<unknown> = Promise.resolve();
function ask(code: string, body: Ask): Promise<Me | null> {
  const next = last.then(async () => {
    const id = await profileId(code);
    const res = await post('/api/profile', id, body).catch(() => {
      throw new Error('offline');
    });
    const reply = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(res.status === 429 ? 'busy' : reply.error);
    return reply.me as Me | null;
  });
  last = next.catch(() => {});
  return next;
}

/** After a sync: how the username stands, and the week's score if it is on the leaderboard. */
async function refresh(code: string): Promise<void> {
  try {
    const sent = !!myProfile()?.public;
    let me = await ask(code, sent ? { score: myScore() } : {});
    if (me?.public && !sent) me = await ask(code, { score: myScore() }); // joined on another device
    if (syncState()?.code === code) save(code, me);
  } catch (e) {
    console.warn('username not checked:', (e as Error).message);
  }
}

let checkedAt: string | undefined;
onSyncChange(() => {
  const s = syncState();
  if (!s?.lastAt || s.lastAt === checkedAt) return;
  checkedAt = s.lastAt;
  void refresh(s.code);
});

/** Chooses or changes a username, turning sync on if it is off. Returns what went wrong, if anything. */
export async function chooseUsername(username: string): Promise<string | null> {
  const sync = syncState();
  if (sync?.deleting) return 'Your synced copy is still being deleted. Try again when you are online.';
  const code = sync?.code ?? newCode();
  try {
    // The name first, so sync isn't turned on for a name that turns out to be taken.
    const me = await ask(code, { username });
    if (!sync) {
      const wrong = await turnOnSync(code);
      if (wrong) {
        void post('/api/profile', await profileId(code), {}, 'DELETE').catch(() => {});
        return wrong;
      }
    }
    save(code, me);
    return null;
  } catch (e) {
    return words((e as Error).message);
  }
}

/** Joins or leaves the leaderboard. Returns what went wrong, if anything. */
export async function setOnLeaderboard(on: boolean): Promise<string | null> {
  const sync = syncState();
  if (!sync) return words('');
  try {
    save(sync.code, await ask(sync.code, on ? { public: true, score: myScore() } : { public: false }));
    return null;
  } catch (e) {
    return words((e as Error).message);
  }
}

/** This week's leaderboard. Throws with a message fit to show. */
export async function loadBoard(): Promise<Board> {
  const sync = syncState();
  const res = await post('/api/leaderboard', sync && myProfile()?.public ? await profileId(sync.code) : null, {}).catch(() => {
    throw new Error('The leaderboard needs a connection. Try again when you are online.');
  });
  if (!res.ok) throw new Error(words(res.status === 429 ? 'busy' : ''));
  return res.json();
}

export const reportName = (publicId: string, username: string): Promise<boolean> =>
  post('/api/leaderboard/report', null, { publicId, username }).then((r) => r.ok, () => false);

/** People hidden from your own view of the leaderboard, on this device. */
export const hiddenPeople = () => load<string[]>(HIDDEN_KEY, []);
export const setHiddenPeople = (ids: string[]) => store(HIDDEN_KEY, ids);
