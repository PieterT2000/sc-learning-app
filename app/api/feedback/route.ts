import { NextRequest, NextResponse } from 'next/server';
import { guard, tooLarge } from '@/lib/apiGuard';
import { parseFeedback } from '@/lib/feedback';
import { appVersion, emailSupport } from '@/lib/supportEmail';

export const runtime = 'nodejs';

/** Emails a message from Settings > Give feedback to support. It shares the grade reports' limit, as it draws on the same allowance of emails. */
export async function POST(req: NextRequest) {
  const refused = await guard(req, 'report');
  if (refused) return refused;
  if (tooLarge(req, 40_000)) return NextResponse.json({ error: 'Too large.' }, { status: 413 });
  const text = parseFeedback((await req.json().catch(() => null))?.text);
  if (!text) return NextResponse.json({ error: 'Nothing to send.' }, { status: 400 });
  return emailSupport('feedback', { subject: 'Catechesis feedback', text: `${text}\n\nApp version: ${appVersion()}` });
}
