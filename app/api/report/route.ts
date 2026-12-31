import { NextRequest, NextResponse } from 'next/server';
import { guard, tooLarge } from '@/lib/apiGuard';
import { parseReports, reportEmail } from '@/lib/gradeReport';
import { onCloudflare } from '@/lib/cloudflare';
import { emailSupport } from '@/lib/supportEmail';

export const runtime = 'nodejs';

/**
 * Emails flagged grades to support through Cloudflare (`send_email` in wrangler.jsonc), which is free to a verified
 * address of our own. The recipient and the shape of the message are fixed here.
 */
export async function POST(req: NextRequest) {
  const refused = await guard(req, 'report');
  if (refused) return refused;
  if (tooLarge(req, 100_000)) return NextResponse.json({ error: 'Too large.' }, { status: 413 });

  const body = await req.json().catch(() => null);
  const reports = parseReports(body?.reports);
  if (!reports) return NextResponse.json({ error: 'Not a grade report.' }, { status: 400 });

  if (!onCloudflare()) {
    console.error('report: emails are only sent from Cloudflare');
    return NextResponse.json({ error: 'Reports are not set up.' }, { status: 503 });
  }

  const version = process.env.COMMIT_SHA?.slice(0, 7) ?? 'local';
  try {
    await emailSupport(reportEmail(reports, version));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('report: sending failed:', err);
    return NextResponse.json({ error: 'Could not send.' }, { status: 502 });
  }
}
