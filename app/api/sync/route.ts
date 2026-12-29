import { NextRequest, NextResponse } from 'next/server';
import { guard, tooLarge } from '@/lib/apiGuard';
import { bindings, onCloudflare } from '@/lib/cloudflare';
import { deleteCopy, MAX_COPY, readCopy, validData, validId, writeCopy, type Db } from '@/lib/syncStore';

export const runtime = 'nodejs';

/**
 * Sync between devices (lib/sync.ts): POST reads a copy, PUT saves one, DELETE removes one. Reading is a POST because
 * a browser leaves the Origin header, which guard() checks, off a GET. The copy's id goes in the Authorization
 * header, which Cloudflare leaves out of its logs: anyone with the id could delete the copy, though not read it.
 */
async function handle(req: NextRequest, action: (db: Db, id: string) => Promise<NextResponse>): Promise<NextResponse> {
  const refused = await guard(req, 'sync');
  if (refused) return refused;
  const id = req.headers.get('authorization')?.replace(/^Bearer /, '');
  if (!validId(id)) return NextResponse.json({ error: 'Not a sync id.' }, { status: 400 });
  if (!onCloudflare()) return NextResponse.json({ error: 'Sync is only available on Cloudflare.' }, { status: 503 });
  try {
    const { DB } = await bindings<{ DB: Db }>();
    return await action(DB, id);
  } catch (err) {
    console.error('sync failed:', err);
    return NextResponse.json({ error: 'Sync failed. See server logs.' }, { status: 500 });
  }
}

const saved = (version: number, body: string | null = null) =>
  new NextResponse(body, { headers: { 'X-Copy-Version': String(version), 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });

export const POST = (req: NextRequest) =>
  handle(req, async (db, id) => {
    const copy = await readCopy(db, id);
    return copy ? saved(copy.version, copy.data) : NextResponse.json({ error: 'No copy.' }, { status: 404 });
  });

export const PUT = (req: NextRequest) =>
  handle(req, async (db, id) => {
    const from = Number(req.headers.get('x-copy-version') ?? NaN);
    if (!Number.isInteger(from) || from < 0) return NextResponse.json({ error: 'No version.' }, { status: 400 });
    if (tooLarge(req, MAX_COPY)) return NextResponse.json({ error: 'Too large.' }, { status: 413 });
    const data = await req.text();
    if (!validData(data)) return NextResponse.json({ error: 'Not a copy.' }, { status: 400 });
    const result = await writeCopy(db, id, data, from);
    if (result === 'conflict') return NextResponse.json({ error: 'The copy has changed.' }, { status: 409 });
    if (result === 'full') {
      console.error('sync: the database is nearly full, so new copies are refused');
      return NextResponse.json({ error: 'No room for new copies.' }, { status: 507 });
    }
    return saved(result);
  });

export const DELETE = (req: NextRequest) =>
  handle(req, async (db, id) => {
    await deleteCopy(db, id);
    return new NextResponse(null, { status: 204 });
  });
