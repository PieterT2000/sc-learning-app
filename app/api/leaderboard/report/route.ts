import { NextRequest, NextResponse } from 'next/server';
import { guard, tooLarge } from '@/lib/apiGuard';
import { bindings, onCloudflare } from '@/lib/cloudflare';
import { report } from '@/lib/profileStore';
import { SITE_URL } from '@/lib/site';
import { emailSupport } from '@/lib/supportEmail';
import type { Db } from '@/lib/syncStore';

export const runtime = 'nodejs';

/** After this many, more reports of a name are only counted, so one name can't use up the day's emails. */
const MAX_EMAILS = 3;

/** Reports a name on the leaderboard: it goes to the top of the review page, and we are emailed. */
export async function POST(req: NextRequest) {
  const refused = await guard(req, 'report');
  if (refused) return refused;
  if (tooLarge(req, 1_000)) return NextResponse.json({ error: 'bad-request' }, { status: 413 });
  const body = await req.json().catch(() => null);
  if (typeof body?.publicId !== 'string' || typeof body?.username !== 'string') return NextResponse.json({ error: 'bad-request' }, { status: 400 });
  if (!onCloudflare()) return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  try {
    const { DB } = await bindings<{ DB: Db }>();
    const reports = await report(DB, body.publicId, body.username);
    if (reports && reports <= MAX_EMAILS) {
      // If the email fails, the name is still at the top of the review page.
      await emailSupport('leaderboard report', {
        subject: `Name reported: ${body.username}`,
        text: `"${body.username}" on the leaderboard has been reported (${reports} in all).\n\nReview names: ${SITE_URL}/admin`,
      });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('leaderboard report failed:', err);
    return NextResponse.json({ error: 'failed' }, { status: 500 });
  }
}
