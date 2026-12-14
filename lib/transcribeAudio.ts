/** `questionId` lets the server prime speech-to-text with that answer's unusual words. */
export async function transcribeAudio(
  blob: Blob,
  filename: string,
  questionId: number
): Promise<string> {
  const formData = new FormData();
  formData.append('audio', blob, filename);
  formData.append('questionId', String(questionId));

  const res = await fetch('/api/transcribe', { method: 'POST', body: formData });
  const data = await res.json();

  if (!res.ok) throw new Error(data.error || 'Transcription failed.');
  return data.transcript || '';
}
