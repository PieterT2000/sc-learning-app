import { NextRequest, NextResponse } from 'next/server';
import { DEFAULT_ANSWER_CHAIN, DEFAULT_TRIGGER_CHAIN, createCooldown, failureStatus, parseChain, runChain } from '@/lib/stt/chain';
import { PROVIDERS, isConfigured, runProvider } from '@/lib/stt/providers';
import { guard, tooLarge } from '@/lib/apiGuard';

// Using the Node.js runtime (not Edge) for this prototype: it has the most
// reliable FormData/Blob handling across environments. Swap to `edge` later
// if you want lower cold-start latency -
// the logic below doesn't depend on the runtime.
export const runtime = 'nodejs';

const KNOWN = PROVIDERS.map((p) => p.id);
const cooldown = createCooldown();

/**
 * Past this, a service counts as failed and the next one is tried. The app
 * itself gives up after 20 seconds (lib/transcribeAudio.ts), so two services
 * fit inside that.
 */
const SERVICE_TIMEOUT_MS = 8_000;

/** A recording can run to 10 minutes (maxRecordingForeverMs in lib/handsFreeConfig.ts), about 2.4 MB at 32 kbit/s; this is the host's upload limit. */
const MAX_AUDIO_BYTES = 4_500_000;
const tooBig = () => NextResponse.json({ error: 'Recording too large.' }, { status: 413 });

export async function POST(req: NextRequest) {
  if (tooLarge(req, MAX_AUDIO_BYTES)) return tooBig();
  try {
    const incoming = await req.formData();
    const trigger = incoming.get('purpose') === 'trigger';
    const refused = guard(req, trigger ? 'commands' : 'answers');
    if (refused) return refused;
    const audio = incoming.get('audio');

    if (!audio || !(audio instanceof Blob)) {
      return NextResponse.json({ error: 'No audio file provided.' }, { status: 400 });
    }
    if (audio.size > MAX_AUDIO_BYTES) return tooBig();

    // Important for cross-browser support: iOS Safari's MediaRecorder emits
    // audio/mp4 (sometimes audio/aac), not audio/webm;codecs=opus like
    // Chrome/Firefox. We don't assume a container here - we forward whatever
    // Blob the client captured, using its own type/filename. Both services
    // accept common containers (webm, mp4, m4a, ogg, wav, mp3).
    const filename = (audio as File).name || 'audio.webm';

    // Listening for voice commands ("Submit", "Skip"...) uses the small, cheap models, which also
    // have their own limits, so those checks can't use up what answers are graded with. They get
    // no hints, so they aren't nudged into hearing things. Answers get the old words of that
    // question (only those words, never the answer itself, or it would "hear" a right answer).
    const kind = trigger ? 'trigger' : 'answer';
    const ids = trigger
      ? parseChain(process.env.STT_TRIGGER_PROVIDERS, KNOWN, DEFAULT_TRIGGER_CHAIN)
      : parseChain(process.env.STT_PROVIDERS, KNOWN, DEFAULT_ANSWER_CHAIN);
    const questionId = Number(incoming.get('questionId')) || undefined;

    const { answered, failed } = await runChain(
      ids,
      isConfigured,
      (id) => runProvider(id, audio, filename, { questionId, hints: !trigger, timeoutMs: SERVICE_TIMEOUT_MS }),
      cooldown
    );

    // Which service answered, and how long it took, so a limit is seen coming in the logs.
    for (const f of failed) {
      console.error(`stt ${kind} ${f.id} failed in ${f.ms}ms (${f.status ?? 'no status'}): ${f.error}`);
    }
    if (answered) {
      console.log(`stt ${kind} ${answered.id} ok in ${answered.ms}ms${failed.length ? ` after ${failed.length} failed` : ''}`);
      return NextResponse.json({ transcript: answered.text, provider: answered.id });
    }

    if (failed.length === 0) {
      return NextResponse.json(
        { error: 'No speech-to-text service is set up on the server (set OPENAI_API_KEY or GROQ_API_KEY).' },
        { status: 500 }
      );
    }
    return NextResponse.json(
      // The services' own reasons (e.g. "invalid file format") make a phone's failure readable from its report.
      { error: `Speech-to-text failed (${failed.map((f) => `${f.id}: ${f.error?.slice(0, 160) ?? f.status ?? 'no response'}`).join('; ')}).` },
      { status: failureStatus(failed) }
    );
  } catch (err) {
    console.error('Transcription route failed:', err);
    return NextResponse.json({ error: 'Transcription failed. See server logs.' }, { status: 500 });
  }
}
