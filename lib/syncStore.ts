/**
 * The server's side of sync: one encrypted copy of progress for each sync code. The id and the key both come from
 * the code, on the device (lib/sync.ts), and only the id is sent, so nothing here can be read or traced to a person.
 */
export interface Db {
  prepare(sql: string): { bind(...values: unknown[]): { all(): Promise<{ results: Record<string, unknown>[]; meta: { size_after?: number } }> } };
}

/** The largest copy kept, in characters. About 50 attempts at every question come to a quarter of this. */
export const MAX_COPY = 1_000_000;
/** No new copies past this, so sync can't fill the free 500 MB database, which the reading voice's count shares. */
const MAX_DATABASE_BYTES = 400_000_000;

const ID = /^[0-9a-f]{64}$/;
const DATA = /^[A-Za-z0-9+/]+=*$/;
export const validId = (id: string | null | undefined): id is string => !!id && ID.test(id);
export const validData = (data: string) => data.length <= MAX_COPY && DATA.test(data);

export async function readCopy(db: Db, id: string): Promise<{ data: string; version: number } | null> {
  const { results } = await db.prepare('SELECT data, version FROM sync_copies WHERE id = ?').bind(id).all();
  return (results[0] as { data: string; version: number } | undefined) ?? null;
}

/**
 * Saves a copy over the version it was made from (0 for a first copy) and returns its new version.
 * 'conflict' if the copy has changed or gone since; 'full' if there is no room for another.
 */
export async function writeCopy(db: Db, id: string, data: string, from: number, now = new Date()): Promise<number | 'conflict' | 'full'> {
  const at = now.toISOString();
  if (from === 0) {
    const { meta } = await db.prepare('SELECT ?').bind(1).all();
    if ((meta.size_after ?? 0) > MAX_DATABASE_BYTES) return 'full';
  }
  const { results } =
    from === 0
      ? await db.prepare('INSERT INTO sync_copies (id, data, version, updated_at) VALUES (?, ?, 1, ?) ON CONFLICT (id) DO NOTHING RETURNING version').bind(id, data, at).all()
      : await db.prepare('UPDATE sync_copies SET data = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ? RETURNING version').bind(data, at, id, from).all();
  return results.length ? (results[0].version as number) : 'conflict';
}

export async function deleteCopy(db: Db, id: string): Promise<void> {
  await db.prepare('DELETE FROM sync_copies WHERE id = ?').bind(id).all();
}
