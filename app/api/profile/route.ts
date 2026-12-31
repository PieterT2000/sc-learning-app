import { NextRequest, NextResponse } from 'next/server';
import { guard, tooLarge } from '@/lib/apiGuard';
import { bindings, onCloudflare } from '@/lib/cloudflare';
import { parseScore } from '@/lib/leaderboard';
import { claim, deleteProfile, join, leave, readMe, saveScore } from '@/lib/profileStore';
import { validId, type Db } from '@/lib/syncStore';

export const runtime = 'nodejs';

const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });

async function handle(req: NextRequest, action: (db: Db, id: string) => Promise<NextResponse>): Promise<NextResponse> {
  const refused = await guard(req, 'profile');
  if (refused) return refused;
  const id = req.headers.get('authorization')?.replace(/^Bearer /, '');
  if (!validId(id)) return fail('bad-request', 400);
  if (!onCloudflare()) return fail('unavailable', 503);
  try {
    return await action((await bindings<{ DB: Db }>()).DB, id);
  } catch (err) {
    console.error('profile failed:', err);
    return fail('failed', 500);
  }
}

/**
 * Your own username (lib/myProfile.ts). The Authorization header holds a value made from the sync code. The body may
 * ask for a `username`, turn `public` on or off, and bring a `score`; the reply is how things then stand.
 */
export const POST = (req: NextRequest) =>
  handle(req, async (db, id) => {
    if (tooLarge(req, 5_000)) return fail('bad-request', 413);
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') return fail('bad-request', 400);
    const score = body.score === undefined ? undefined : parseScore(body.score);
    if (score === null) return fail('bad-request', 400);

    if (body.username !== undefined) {
      const result = await claim(db, id, body.username);
      if (result !== 'ok') return fail(result, result === 'taken' ? 409 : 400);
    }
    if (body.public === true && !(await join(db, id))) return fail('no-username', 400);
    if (body.public === false) await leave(db, id);
    if (score) await saveScore(db, id, score);
    return NextResponse.json({ me: await readMe(db, id) }, { headers: { 'Cache-Control': 'no-store' } });
  });

export const DELETE = (req: NextRequest) =>
  handle(req, async (db, id) => {
    await deleteProfile(db, id);
    return new NextResponse(null, { status: 204 });
  });
