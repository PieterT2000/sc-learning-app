import { NextRequest, NextResponse } from 'next/server';
import { DEFAULT_RATE, voiceRequest } from '@/lib/googleVoice';
import { guard, tooLarge } from '@/lib/apiGuard';
import { spendVoice } from '@/lib/voiceAllowance';

export const runtime = 'nodejs';

// The longest thing the app reads is an answer (about 500 characters) with a few words around it.
// Longer text is refused, so the monthly allowance can't be spent in big pieces; the app then uses the browser voice.
const MAX_TEXT_LEN = 1200;
export async function POST(req: NextRequest) {
  // 501 tells the app to use the browser's voice for the rest of the session.
  const key = process.env.GOOGLE_TTS_KEY;
  if (!key) return NextResponse.json({ error: 'The Google voice is not configured (set GOOGLE_TTS_KEY).' }, { status: 501 });

  const refused = await guard(req, 'tts');
  if (refused) return refused;
  if (tooLarge(req, 4 * MAX_TEXT_LEN)) return NextResponse.json({ error: 'Text too long.' }, { status: 413 });

  const body = await req.json().catch(() => null);
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  const rate = typeof body?.rate === 'number' && Number.isFinite(body.rate) ? body.rate : DEFAULT_RATE;
  if (!text) return NextResponse.json({ error: 'No text provided.' }, { status: 400 });
  if (text.length > MAX_TEXT_LEN) return NextResponse.json({ error: 'Text too long.' }, { status: 413 });

  const { body: request, chars } = voiceRequest(text, rate);

  try {
    if (!(await spendVoice(chars))) {
      console.warn('tts: this month\'s free characters are used up');
      return NextResponse.json({ error: 'The monthly voice allowance is used up.' }, { status: 501 });
    }
    const res = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error('Google TTS error:', res.status, await res.text().catch(() => ''));
      // The app uses the browser's voice for this clip.
      return NextResponse.json({ error: `Google TTS error (${res.status}).` }, { status: 502 });
    }
    const { audioContent } = (await res.json()) as { audioContent: string };
    return new NextResponse(Buffer.from(audioContent, 'base64'), {
      headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    console.error('TTS route failed:', err);
    return NextResponse.json({ error: 'TTS failed. See server logs.' }, { status: 500 });
  }
}
