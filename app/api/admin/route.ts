import { NextRequest, NextResponse } from 'next/server';
import { signedIn } from '@/lib/access';
import { guard, tooLarge } from '@/lib/apiGuard';
import { bindings, onCloudflare } from '@/lib/cloudflare';
import { listNames, removeName, unban } from '@/lib/profileStore';
import type { Db } from '@/lib/syncStore';

export const runtime = 'nodejs';

/** The review page's list, after removing, banning or unbanning if asked. Only for those Cloudflare Access let in (lib/access.ts). */
export async function POST(req: NextRequest) {
  const refused = await guard(req, 'profile');
  if (refused) return refused;
  const who = await signedIn(req.headers.get('cf-access-jwt-assertion'), { team: process.env.ACCESS_TEAM, aud: process.env.ACCESS_AUD });
  if (!who) return NextResponse.json({ error: 'Not allowed.' }, { status: 403 });
  if (tooLarge(req, 1_000)) return NextResponse.json({ error: 'Too large.' }, { status: 413 });
  if (!onCloudflare()) return NextResponse.json({ error: 'Only available on Cloudflare.' }, { status: 503 });
  const { action, publicId, name } = (await req.json().catch(() => null)) ?? {};
  try {
    const { DB } = await bindings<{ DB: Db }>();
    let done = true;
    if (action) {
      if (typeof publicId !== 'string' || typeof name !== 'string') return NextResponse.json({ error: 'Not a request.' }, { status: 400 });
      if (action === 'remove' || action === 'ban') done = await removeName(DB, publicId, name, action === 'ban');
      else if (action === 'unban') done = await unban(DB, publicId);
      else return NextResponse.json({ error: 'Not a request.' }, { status: 400 });
    }
    return NextResponse.json({ done, ...(await listNames(DB)) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('admin failed:', err);
    return NextResponse.json({ error: 'Failed. See server logs.' }, { status: 500 });
  }
}
