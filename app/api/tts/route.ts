import { NextRequest, NextResponse } from 'next/server';
import { pauseAroundQuotes } from '@/lib/speechPauses';
import { guard, tooLarge } from '@/lib/apiGuard';
import { spendVoice } from '@/lib/voiceAllowance';

export const runtime = 'nodejs';

// Google Cloud Text-to-Speech. A WaveNet voice has 4 million free characters a month; the newer kinds have
// 1 million and cost more, so changing the kind of voice means changing MONTHLY_CHARS in lib/voiceAllowance.ts.
const VOICE = 'en-GB-Wavenet-B';
// The longest thing the app reads is an answer (up to about 1,800 characters in the Larger Catechism) with a few words around it.
// Longer text is refused, so the monthly allowance can't be spent in big pieces; the app then uses the browser voice.
const MAX_TEXT_LEN = 2000;
// How long to stop before and after a quoted phrase, so it's clear where the quote is.
const QUOTE_PAUSE = '<break time="250ms"/>';
// Lets "Gold" land before "Word perfect". It replaces the voice's own pause of about 400ms, so this is 200ms longer.
const GOLD_PAUSE = '<break time="600ms"/>';

const xmlEscape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export async function POST(req: NextRequest) {
  // 501 tells the app to use the browser's voice for the rest of the session.
  const key = process.env.GOOGLE_TTS_KEY;
  if (!key) return NextResponse.json({ error: 'The Google voice is not configured (set GOOGLE_TTS_KEY).' }, { status: 501 });

  const refused = await guard(req, 'tts');
  if (refused) return refused;
  if (tooLarge(req, 4 * MAX_TEXT_LEN)) return NextResponse.json({ error: 'Text too long.' }, { status: 413 });

  const body = await req.json().catch(() => null);
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  const rate = typeof body?.rate === 'number' && Number.isFinite(body.rate) ? body.rate : 0.95;
  if (!text) return NextResponse.json({ error: 'No text provided.' }, { status: 400 });
  if (text.length > MAX_TEXT_LEN) return NextResponse.json({ error: 'Text too long.' }, { status: 413 });

  // Google counts the tags as characters too, so they are sent only when there is a pause to add.
  const paused = pauseAroundQuotes(xmlEscape(text), QUOTE_PAUSE).replace(/^Gold\. /, `Gold.${GOLD_PAUSE} `);
  const input = paused.includes('<break') ? { ssml: `<speak>${paused}</speak>` } : { text };

  try {
    if (!(await spendVoice((input.ssml ?? input.text)!.length))) {
      console.warn('tts: this month\'s free characters are used up');
      return NextResponse.json({ error: 'The monthly voice allowance is used up.' }, { status: 501 });
    }
    const res = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key },
      body: JSON.stringify({
        input,
        voice: { languageCode: 'en-GB', name: VOICE },
        audioConfig: { audioEncoding: 'MP3', speakingRate: Math.min(1.5, Math.max(0.5, rate)) },
      }),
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
