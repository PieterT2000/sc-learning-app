/**
 * The server's side of usernames and the leaderboard: the tables in migrations/0003_profiles.sql.
 *
 * A person is known only by a value made from their sync code (profileId in lib/sync.ts). It isn't the id of their
 * encrypted copy, so nothing here says which copy is whose. It is as good as a password, so no function returns it.
 */
import { allowedUsername } from './blockedWords';
import { ukWeek, validUsername, type Board, type BoardRow, type Me, type Score } from './leaderboard';
import type { Db } from './syncStore';

const DAY = 24 * 60 * 60_000;
const RENAME_MS = 7 * DAY;
const UNUSED_MS = 365 * DAY;
const TOP = 50;

const run = async (db: Db, sql: string, ...values: unknown[]) => (await db.prepare(sql).bind(...values).all()).results;

type Row = { public_id: string; username: string | null; renamed_at: string | null; status: Me['status']; public: number };
const toMe = (r: Row, now: Date): Me => {
  const from = r.renamed_at ? Date.parse(r.renamed_at) + RENAME_MS : 0;
  return {
    username: r.username,
    status: r.status,
    public: !!r.public,
    renameFrom: from > now.getTime() ? new Date(from).toISOString() : null,
    publicId: r.public_id,
  };
};

/** Someone's own username, noting that they are still using it; null if they have none. */
export async function readMe(db: Db, id: string, now = new Date()): Promise<Me | null> {
  const [row] = await run(db, 'UPDATE profiles SET synced_at = ? WHERE id = ? RETURNING *', now.toISOString(), id);
  return row ? toMe(row as unknown as Row, now) : null;
}

export type ClaimResult = 'ok' | 'invalid' | 'not-allowed' | 'taken' | 'too-soon' | 'banned';

/** Gives someone a username, or changes it. Each write is one statement, so two people can't get one name at the same moment. */
export async function claim(db: Db, id: string, name: string, now = new Date()): Promise<ClaimResult> {
  if (!validUsername(name)) return 'invalid';
  if (!allowedUsername(name)) return 'not-allowed';
  await deleteUnused(db, now);
  const key = name.toLowerCase();
  const at = now.toISOString();
  const free = 'NOT EXISTS (SELECT 1 FROM blocked_names WHERE name_key = ?)';
  const added = await run(
    db,
    `INSERT INTO profiles (id, public_id, username, name_key, synced_at) SELECT ?, ?, ?, ?, ? WHERE ${free} ON CONFLICT DO NOTHING RETURNING 1`,
    id, crypto.randomUUID(), name, key, at, key
  );
  if (added.length) return 'ok';
  // Someone whose name was removed may choose another at once.
  const changed = await run(
    db,
    `UPDATE OR IGNORE profiles SET username = ?, name_key = ?, renamed_at = CASE WHEN status = 'removed' THEN NULL ELSE ? END, status = NULL,
       reports = 0, public_at = CASE WHEN public = 1 THEN ? ELSE NULL END, synced_at = ?
     WHERE id = ? AND status IS NOT 'banned' AND (status = 'removed' OR renamed_at IS NULL OR renamed_at <= ?) AND ${free} RETURNING 1`,
    name, key, at, at, at, id, new Date(now.getTime() - RENAME_MS).toISOString(), key
  );
  if (changed.length) return 'ok';
  const me = await readMe(db, id, now);
  if (me?.status === 'banned') return 'banned';
  return me?.renameFrom && me.status !== 'removed' ? 'too-soon' : 'taken';
}

/** Puts someone on the leaderboard. False if they have no username. */
export async function join(db: Db, id: string, now = new Date()): Promise<boolean> {
  const rows = await run(
    db,
    'UPDATE profiles SET public_at = CASE WHEN public = 1 THEN public_at ELSE ? END, public = 1 WHERE id = ? AND username IS NOT NULL AND status IS NULL RETURNING 1',
    now.toISOString(), id
  );
  return rows.length > 0;
}

const NOT_PUBLIC = 'public = 0, public_at = NULL, week = NULL, points = 0, points_at = NULL, figures = NULL';

/** Takes someone off the leaderboard and deletes their public figures. */
export const leave = (db: Db, id: string) => run(db, `UPDATE profiles SET ${NOT_PUBLIC} WHERE id = ?`, id);

/** Keeps the points and figures of someone on the leaderboard. Points for any week but this one are ignored. */
export async function saveScore(db: Db, id: string, score: Score, now = new Date()): Promise<void> {
  const week = ukWeek(now);
  if (score.week !== week) return;
  await run(
    db,
    'UPDATE profiles SET points_at = CASE WHEN week = ? AND points = ? THEN points_at ELSE ? END, week = ?, points = ?, figures = ? WHERE id = ? AND public = 1',
    week, score.points, now.toISOString(), week, score.points, JSON.stringify(score.figures), id
  );
}

/** Deletes someone's username and figures. A ban stays, or deleting would lift it. */
export const deleteProfile = (db: Db, id: string) => run(db, "DELETE FROM profiles WHERE id = ? AND status IS NOT 'banned'", id);

/** Names whose devices haven't synced for a year. ponytail: cleared as names are chosen or reviewed, not on a timer. */
const deleteUnused = (db: Db, now: Date) =>
  run(db, "DELETE FROM profiles WHERE synced_at < ? AND status IS NOT 'banned'", new Date(now.getTime() - UNUSED_MS).toISOString());

// --- the leaderboard --------------------------------------------------------------

export async function readBoard(db: Db, id: string | null, now = new Date()): Promise<Board> {
  const week = ukWeek(now);
  const rows = await run(
    db,
    `SELECT public_id, username, points, figures FROM profiles WHERE public = 1 AND week = ? AND points > 0 ORDER BY points DESC, points_at, public_id LIMIT ${TOP}`,
    week
  );
  const top = rows.map((r, i): BoardRow => ({
    rank: i + 1,
    publicId: r.public_id as string,
    username: r.username as string,
    points: r.points as number,
    figures: JSON.parse(r.figures as string),
  }));
  const [mine] = id ? await run(db, 'SELECT public_id, week, points, points_at FROM profiles WHERE id = ? AND public = 1', id) : [];
  if (!mine) return { top, me: null };
  const publicId = mine.public_id as string;
  if (mine.week !== week || !mine.points) return { top, me: { publicId, rank: null, points: 0 } };
  const [{ n }] = await run(
    db,
    'SELECT count(*) AS n FROM profiles WHERE public = 1 AND week = ? AND (-points, points_at, public_id) < (?, ?, ?)',
    week, -(mine.points as number), mine.points_at, publicId
  );
  return { top, me: { publicId, rank: (n as number) + 1, points: mine.points as number } };
}

/** Counts a report against a public name; returns how many it has, or null if it isn't there any more. */
export async function report(db: Db, publicId: string, name: string): Promise<number | null> {
  const [row] = await run(db, 'UPDATE profiles SET reports = reports + 1 WHERE public_id = ? AND username = ? AND public = 1 RETURNING reports', publicId, name);
  return row ? (row.reports as number) : null;
}

// --- reviewing names --------------------------------------------------------------

export interface NameList {
  names: { publicId: string; name: string; at: string; reports: number }[];
  banned: { publicId: string; name: string; at: string }[];
}

export async function listNames(db: Db, now = new Date()): Promise<NameList> {
  await deleteUnused(db, now);
  // ponytail: the newest 500 and every reported one that fits; add pages if there are ever more.
  const names = await run(
    db,
    'SELECT public_id AS publicId, username AS name, public_at AS at, reports FROM profiles WHERE public = 1 ORDER BY reports > 0 DESC, public_at DESC LIMIT 500'
  );
  const banned = await run(db, "SELECT public_id AS publicId, last_name AS name, banned_at AS at FROM profiles WHERE status = 'banned' ORDER BY banned_at DESC");
  return { names, banned } as unknown as NameList;
}

/**
 * Takes a name away and blocks it for everyone. The person must choose another, or with `ban` may not have one.
 * False if they have changed it since the list was read, so a name nobody has looked at is never removed.
 */
export async function removeName(db: Db, publicId: string, name: string, ban: boolean, now = new Date()): Promise<boolean> {
  const at = now.toISOString();
  await run(db, 'INSERT INTO blocked_names (name_key, at) SELECT name_key, ? FROM profiles WHERE public_id = ? AND username = ? ON CONFLICT DO NOTHING', at, publicId, name);
  const rows = await run(
    db,
    `UPDATE profiles SET username = NULL, name_key = NULL, renamed_at = NULL, reports = 0, ${NOT_PUBLIC}, status = ?, last_name = ?, banned_at = ? WHERE public_id = ? AND username = ? RETURNING 1`,
    ban ? 'banned' : 'removed', ban ? name : null, ban ? at : null, publicId, name
  );
  return rows.length > 0;
}

/** Lets someone choose a new username. The old one stays blocked. */
export async function unban(db: Db, publicId: string, now = new Date()): Promise<boolean> {
  const rows = await run(
    db,
    "UPDATE profiles SET status = 'removed', last_name = NULL, banned_at = NULL, synced_at = ? WHERE public_id = ? AND status = 'banned' RETURNING 1",
    now.toISOString(), publicId
  );
  return rows.length > 0;
}

