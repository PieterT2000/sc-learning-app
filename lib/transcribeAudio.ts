/** `questionId` lets the server prime speech-to-text with that answer's unusual words. */
export async function transcribeAudio(
  blob: Blob,
  filename: string,
  questionId: number
): Promise<string> {
  const formData = new FormData();
  formData.append('audio', blob, filename);
  formData.append('questionId', String(questionId));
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

async function send(formData: FormData): Promise<string> {
  const res = await fetch('/api/transcribe', {
    method: 'POST',
    body: formData,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = await res.json();

  if (!res.ok) throw new TranscribeError(data.error || 'Transcription failed.', res.status);
  return data.transcript || '';
}
