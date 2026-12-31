import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/apiGuard';
import { bindings, onCloudflare } from '@/lib/cloudflare';
import { readBoard } from '@/lib/profileStore';
import { validId, type Db } from '@/lib/syncStore';

export const runtime = 'nodejs';

/** This week's top 50, and your own place if the Authorization header says who you are. A POST for the reason given in api/sync. */
export async function POST(req: NextRequest) {
  const refused = await guard(req, 'profile');
  if (refused) return refused;
  if (!onCloudflare()) return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  const id = req.headers.get('authorization')?.replace(/^Bearer /, '');
  try {
    const { DB } = await bindings<{ DB: Db }>();
    return NextResponse.json(await readBoard(DB, validId(id) ? id : null), { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('leaderboard failed:', err);
    return NextResponse.json({ error: 'failed' }, { status: 500 });
  }
}
