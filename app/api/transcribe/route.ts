import { NextRequest, NextResponse } from 'next/server';
import { cleanTranscript } from '@/lib/transcriptCleanup';
import { hardWordsFor } from '@/lib/scoring';

// Using the Node.js runtime (not Edge) for this prototype: it has the most
// reliable FormData/Blob handling across environments. Swap to `edge` later
// if you want lower cold-start latency -
// the logic below doesn't depend on the runtime.
export const runtime = 'nodejs';

const ARCHAIC_PROMPT =
  'Westminster Shorter Catechism. Archaic English: thou shalt, doth, maketh, ' +
  'continueth, applieth, effectual calling, sanctification, justification, ' +
  'imputed, pardoneth, accepteth, requireth, communicateth, teacheth, thine, ' +
  'therein, thereof, whereby, wherein, unto. An estate, that estate, the estate.';

export async function POST(req: NextRequest) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'GROQ_API_KEY is not configured on the server.' },
      { status: 500 }
    );
  }

  try {
    const incoming = await req.formData();
    const audio = incoming.get('audio');

    if (!audio || !(audio instanceof Blob)) {
      return NextResponse.json({ error: 'No audio file provided.' }, { status: 400 });
    }

    // Important for cross-browser support: iOS Safari's MediaRecorder emits
    // audio/mp4 (sometimes audio/aac), not audio/webm;codecs=opus like
    // Chrome/Firefox. We don't assume a container here - we forward whatever
    // Blob the client captured, using its own type/filename. Groq's
    // Whisper endpoint accepts common containers (webm, mp4, m4a, ogg, wav, mp3).
    const filename = (audio as File).name || 'audio.webm';

    const forwardForm = new FormData();
    forwardForm.append('file', audio, filename);
    // Listening for voice commands ("done", "skip"...) uses the faster model, which also has its own
    // rate limit, so those checks can't use up the one answers are graded with.
    // It gets no prompt, so it isn't nudged into hearing things.
    if (incoming.get('purpose') === 'trigger') {
      forwardForm.append('model', 'whisper-large-v3-turbo');
    } else {
      forwardForm.append('model', 'whisper-large-v3');
      // Lean Whisper towards the old or unusual words of this answer. Only
      // those words, never the answer itself, or it would "hear" a right answer.
      const hints = hardWordsFor(Number(incoming.get('questionId')));
      forwardForm.append(
        'prompt',
        hints.length ? `${ARCHAIC_PROMPT} Vocabulary: ${hints.join(', ')}.` : ARCHAIC_PROMPT
      );
    }
    // verbose_json splits the text into segments, so silence hallucinations can be dropped.
    forwardForm.append('response_format', 'verbose_json');
    forwardForm.append('language', 'en');

    const groqRes = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: forwardForm,
    });

    if (!groqRes.ok) {
      const errText = await groqRes.text();
      console.error('Groq API error:', groqRes.status, errText);
      return NextResponse.json(
        { error: `Groq API error (${groqRes.status}): ${errText}` },
        { status: groqRes.status }
      );
    }

    const data = await groqRes.json();
    return NextResponse.json({ transcript: cleanTranscript(data) });
  } catch (err) {
    console.error('Transcription route failed:', err);
    return NextResponse.json({ error: 'Transcription failed. See server logs.' }, { status: 500 });
  }
}
