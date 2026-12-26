import { catechism } from './catechism';

/** `questionId` lets the server prime speech-to-text with that answer's unusual words. */
export async function transcribeAudio(
  blob: Blob,
  filename: string,
  questionId: number
): Promise<string> {
  const formData = new FormData();
  formData.append('audio', blob, filename);
  // ponytail: the server's hints come from the Shorter Catechism, so the Larger's answers get the general ones only.
  if (catechism !== 'larger') formData.append('questionId', String(questionId));
  return send(formData);
}

/** A few words checked for a voice command, with a faster model than the answer gets. */
export async function transcribeSnippet(blob: Blob, filename: string): Promise<string> {
  const formData = new FormData();
  formData.append('audio', blob, filename);
  formData.append('purpose', 'trigger');
  return send(formData);
}

/** Past this, give up and treat the service as unreachable rather than wait forever. */
const TIMEOUT_MS = 20_000;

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
    signal: AbortSignal.timeout(TIMEOUT_MS),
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
