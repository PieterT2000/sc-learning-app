import { NextRequest, NextResponse } from 'next/server';
import { PROVIDERS, isConfigured, runProvider, type ProviderId } from '@/lib/stt/providers';
import type { HintMode } from '@/lib/stt/hints';
import { guard } from '@/lib/apiGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The speech-to-text lab (/dev/stt) runs on your own machine. On a deployed site it
 * is off, because anyone could use it to spend your speech-to-text allowance;
 * set STT_LAB=1 on a preview deployment to turn it on there.
 */
const labOn = () => process.env.NODE_ENV !== 'production' || process.env.STT_LAB === '1';

const off = () => NextResponse.json({ error: 'The speech-to-text lab is off.' }, { status: 404 });

/** Which services have what they need set up. */
export async function GET() {
  if (!labOn()) return off();
  return NextResponse.json({
    providers: PROVIDERS.map((p) => ({ ...p, configured: isConfigured(p.id) })),
  });
}

/** One recording, sent to every chosen service at once. */
export async function POST(req: NextRequest) {
  if (!labOn()) return off();
  // Each recording goes to every chosen service, so a preview site with the lab on is limited too.
  const refused = await guard(req, 'lab');
  if (refused) return refused;

  const form = await req.formData();
  const audio = form.get('audio');
  if (!(audio instanceof Blob)) {
    return NextResponse.json({ error: 'No audio file provided.' }, { status: 400 });
  }
  const known = new Set<string>(PROVIDERS.map((p) => p.id));
  const ids = String(form.get('providers') ?? '')
    .split(',')
    .filter((id): id is ProviderId => known.has(id));
  const questionId = Number(form.get('questionId')) || undefined;
  const asked = form.get('hints');
  const hints: HintMode = asked === 'none' || asked === 'answer' ? asked : 'words';
  const filename = (audio as File).name || 'audio.webm';

  const results = await Promise.all(
    ids.map((id) => runProvider(id, audio, filename, { questionId, hints }))
  );
  return NextResponse.json({ results });
}
