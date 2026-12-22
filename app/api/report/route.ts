import { NextRequest, NextResponse } from 'next/server';
import { guard, tooLarge } from '@/lib/apiGuard';
import { parseReports, reportEmail } from '@/lib/gradeReport';
import { SUPPORT_EMAIL } from '@/lib/support';

export const runtime = 'nodejs';

/**
 * Emails flagged grades to support through Resend. The sender is Resend's shared address, which
 * can only write to the account's own address, so the Resend account is the support one and no
 * domain is needed. The recipient and the shape of the message are fixed here.
 */
export async function POST(req: NextRequest) {
  const refused = guard(req, 'report');
  if (refused) return refused;
  if (tooLarge(req, 100_000)) return NextResponse.json({ error: 'Too large.' }, { status: 413 });

  const body = await req.json().catch(() => null);
  const reports = parseReports(body?.reports);
  if (!reports) return NextResponse.json({ error: 'Not a grade report.' }, { status: 400 });

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error('report: RESEND_API_KEY is not set');
    return NextResponse.json({ error: 'Reports are not set up.' }, { status: 503 });
  }

  const version = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Catechesis <onboarding@resend.dev>',
        to: [SUPPORT_EMAIL],
        ...reportEmail(reports, version),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error('report: Resend refused:', res.status, await res.text());
      return NextResponse.json({ error: 'Could not send.' }, { status: 502 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('report: sending failed:', err);
    return NextResponse.json({ error: 'Could not send.' }, { status: 502 });
  }
}
