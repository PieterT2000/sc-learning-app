import { NextRequest, NextResponse } from 'next/server';
import { guard, tooLarge } from '@/lib/apiGuard';
import { parseReports, reportEmail } from '@/lib/gradeReport';
import { appVersion, emailSupport } from '@/lib/supportEmail';

export const runtime = 'nodejs';

/** Emails flagged grades to support. The shape of the message is fixed here (lib/gradeReport.ts). */
export async function POST(req: NextRequest) {
  const refused = await guard(req, 'report');
  if (refused) return refused;
  if (tooLarge(req, 100_000)) return NextResponse.json({ error: 'Too large.' }, { status: 413 });

  const body = await req.json().catch(() => null);
  const reports = parseReports(body?.reports);
  if (!reports) return NextResponse.json({ error: 'Not a grade report.' }, { status: 400 });
  return emailSupport('report', reportEmail(reports, appVersion()));
}
