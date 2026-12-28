import { catechism } from './catechism';

/** The question lets the server prime speech-to-text with that answer's unusual words. */
export async function transcribeAudio(
  blob: Blob,
  filename: string,
  questionId: number
): Promise<string> {
  const formData = new FormData();
  formData.append('audio', blob, filename);
  formData.append('questionId', String(questionId));
  formData.append('catechism', catechism);
  return send(formData);
}

/**
 * Past this, give up and treat the service as unreachable rather than wait forever. The Larger's answers can be
 * minutes long, so they get longer to upload and to be written down (SERVICE_TIMEOUT_MS in app/api/transcribe).
 */
const TIMEOUT_MS = { shorter: 20_000, larger: 50_000 };

/** A refusal from the service, with its HTTP status: 400 means the audio itself was refused. */
export class TranscribeError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** The longest wait for the app's own limit (lib/apiGuard.ts) before trying once more. */
const MAX_LIMIT_WAIT_S = 60;

async function send(formData: FormData, retried = false): Promise<string> {
  const res = await fetch('/api/transcribe', {
    method: 'POST',
    body: formData,
    signal: AbortSignal.timeout(TIMEOUT_MS[catechism]),
  });
  // The app's own limit says when to come back (Retry-After); the services being rate limited doesn't.
  const wait = Number(res.headers.get('Retry-After'));
  if (res.status === 429 && !retried && wait > 0 && wait <= MAX_LIMIT_WAIT_S) {
    await new Promise((r) => setTimeout(r, wait * 1000));
    return send(formData, true);
  }
  const data = await res.json();

  if (!res.ok) throw new TranscribeError(data.error || 'Transcription failed.', res.status);
  return data.transcript || '';
}
