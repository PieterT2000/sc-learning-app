import { cleanTranscript } from '../transcriptCleanup';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { phrasesIn, promptIn, type HintMode } from './hints';

/**
 * The speech-to-text services the lab (/dev/stt) can compare. The live app uses
 * only Cloudflare's Whisper, through /api/transcribe.
 */
export type ProviderId =
  | 'cloudflare-whisper'
  | 'groq-large-v3'
  | 'azure-gb'
  | 'azure-us'
  | 'openai-whisper-1'
  | 'openai-gpt-transcribe'
  | 'openai-gpt-4o-transcribe'
  | 'openai-gpt-4o-mini-transcribe';

export interface ProviderInfo {
  id: ProviderId;
  vendor: 'Azure' | 'Cloudflare' | 'Groq' | 'OpenAI';
  label: string;
  /** How the old words are hinted: a prompt (Whisper-style) or a phrase list. */
  hints: 'prompt' | 'phrases';
  /** What it costs, from the vendors' price lists as last seen; check before relying on it. */
  price: string;
}

export const PROVIDERS: ProviderInfo[] = [
  { id: 'cloudflare-whisper', vendor: 'Cloudflare', label: 'Cloudflare, Whisper large v3 turbo (live app)', hints: 'prompt', price: 'about 3 hours a day free, then about $0.0005/min' },
  { id: 'azure-gb', vendor: 'Azure', label: 'Azure Speech, British English', hints: 'phrases', price: 'about $0.36/hr (Standard S0 resource only)' },
  { id: 'azure-us', vendor: 'Azure', label: 'Azure Speech, American English', hints: 'phrases', price: 'about $0.36/hr (Standard S0 resource only)' },
  { id: 'groq-large-v3', vendor: 'Groq', label: 'Groq, Whisper large v3', hints: 'prompt', price: 'about $0.111/hr, with a small free daily limit' },
  { id: 'openai-whisper-1', vendor: 'OpenAI', label: 'OpenAI whisper-1', hints: 'prompt', price: 'about $0.006/min' },
  { id: 'openai-gpt-transcribe', vendor: 'OpenAI', label: 'OpenAI gpt-transcribe', hints: 'prompt', price: 'about $0.0045/min' },
  { id: 'openai-gpt-4o-transcribe', vendor: 'OpenAI', label: 'OpenAI gpt-4o-transcribe', hints: 'prompt', price: 'about $0.006/min' },
  { id: 'openai-gpt-4o-mini-transcribe', vendor: 'OpenAI', label: 'OpenAI gpt-4o-mini-transcribe', hints: 'prompt', price: 'about $0.003/min' },
];

export interface ProviderResult {
  id: ProviderId;
  text: string;
  /** How long the service took, in milliseconds. */
  ms: number;
  error?: string;
  /** The HTTP status when the service refused, e.g. 429 for a rate limit. */
  status?: number;
}

export function isConfigured(id: ProviderId): boolean {
  const vendor = PROVIDERS.find((p) => p.id === id)?.vendor;
  if (vendor === 'Cloudflare') return true; // no key: the Worker's own AI binding, or the wrangler sign-in in `npm run dev`
  if (vendor === 'Groq') return !!process.env.GROQ_API_KEY;
  if (vendor === 'OpenAI') return !!process.env.OPENAI_API_KEY;
  return !!process.env.AZURE_SPEECH_KEY && azureBase() !== null;
}

class ProviderError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

interface Options {
  questionId?: number;
  hints: HintMode;
  /** Give up on the service after this long (default 30 seconds). */
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 30_000;

export async function runProvider(
  id: ProviderId,
  audio: Blob,
  filename: string,
  options: Options
): Promise<ProviderResult> {
  const started = Date.now();
  try {
    const text = await transcribe(id, audio, filename, options);
    return { id, text, ms: Date.now() - started };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      id,
      text: '',
      ms: Date.now() - started,
      error: message.slice(0, 400),
      status: err instanceof ProviderError ? err.status : undefined,
    };
  }
}

async function transcribe(
  id: ProviderId,
  audio: Blob,
  filename: string,
  options: Options
): Promise<string> {
  switch (id) {
    case 'cloudflare-whisper':
      return cloudflareWhisper(audio, options);
    case 'openai-whisper-1':
    case 'openai-gpt-transcribe':
    case 'openai-gpt-4o-transcribe':
    case 'openai-gpt-4o-mini-transcribe':
      return whisperStyle(
        'https://api.openai.com/v1/audio/transcriptions',
        process.env.OPENAI_API_KEY,
        id.replace('openai-', ''),
        id === 'openai-whisper-1', // the newer models only answer in plain json
        audio,
        filename,
        options
      );
    case 'groq-large-v3':
      return whisperStyle(
        'https://api.groq.com/openai/v1/audio/transcriptions',
        process.env.GROQ_API_KEY,
        'whisper-large-v3',
        true,
        audio,
        filename,
        options
      );
    case 'azure-gb':
      return azureFast('en-GB', audio, filename, options);
    case 'azure-us':
      return azureFast('en-US', audio, filename, options);
  }
}

interface WhisperAi {
  run(model: string, input: Record<string, unknown>): Promise<{ text?: string; segments?: Array<{ text?: string }> }>;
}

async function cloudflareWhisper(audio: Blob, { questionId, hints, timeoutMs = DEFAULT_TIMEOUT_MS }: Options): Promise<string> {
  const { AI } = (await getCloudflareContext({ async: true })).env as unknown as { AI: WhisperAi };
  const heard = AI.run('@cf/openai/whisper-large-v3-turbo', {
    audio: Buffer.from(await audio.arrayBuffer()).toString('base64'),
    language: 'en',
    initial_prompt: promptIn(hints, questionId ?? 0),
    vad_filter: true, // leaves out what isn't speech: from breathing alone, Whisper can answer with the whole prompt
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ProviderError(`No answer after ${timeoutMs / 1000} seconds.`)), timeoutMs);
  });
  return cleanTranscript(await Promise.race([heard, late]).finally(() => clearTimeout(timer)));
}

/** OpenAI and Groq take the same request. */
async function whisperStyle(
  url: string,
  key: string | undefined,
  model: string,
  verbose: boolean,
  audio: Blob,
  filename: string,
  { questionId, hints, timeoutMs = DEFAULT_TIMEOUT_MS }: Options
): Promise<string> {
  if (!key) throw new ProviderError('No API key is set for this service.');
  const form = new FormData();
  form.append('file', audio, filename);
  form.append('model', model);
  form.append('language', 'en');
  form.append('response_format', verbose ? 'verbose_json' : 'json');
  const prompt = promptIn(hints, questionId ?? 0);
  if (prompt) form.append('prompt', prompt);

  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}` },
    body: form,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new ProviderError(`${res.status}: ${await res.text()}`, res.status);
  return cleanTranscript(await res.json());
}

/** The address of the Azure Speech resource, from the region or the endpoint in the settings. */
function azureBase(): string | null {
  const region = process.env.AZURE_SPEECH_REGION;
  const endpoint = process.env.AZURE_SPEECH_ENDPOINT;
  if (region && /^[a-z0-9-]+$/i.test(region)) return `https://${region}.api.cognitive.microsoft.com`;
  if (endpoint) {
    try {
      const u = new URL(endpoint);
      const regional = u.hostname.match(/^([a-z0-9-]+)\.(?:tts\.speech\.microsoft\.com|api\.cognitive\.microsoft\.com)$/i);
      return regional ? `https://${regional[1]}.api.cognitive.microsoft.com` : u.origin;
    } catch {
      return null;
    }
  }
  return null;
}

/** Azure's "fast transcription": one request, the whole recording, the text back. */
async function azureFast(
  locale: string,
  audio: Blob,
  filename: string,
  { questionId, hints, timeoutMs = DEFAULT_TIMEOUT_MS }: Options
): Promise<string> {
  const base = azureBase();
  const key = process.env.AZURE_SPEECH_KEY;
  if (!base || !key) throw new ProviderError('Azure Speech is not set up.');

  const definition: Record<string, unknown> = {
    locales: [locale],
    // The default masks words it thinks are rude, which could eat part of an answer.
    profanityFilterMode: 'None',
  };
  const phrases = phrasesIn(hints, questionId ?? 0);
  if (phrases) definition.phraseList = { phrases, biasingWeight: 5 };

  const form = new FormData();
  form.append('audio', audio, filename);
  form.append('definition', JSON.stringify(definition));

  const res = await fetch(`${base}/speechtotext/transcriptions:transcribe?api-version=2025-10-15`, {
    method: 'POST',
    headers: { 'Ocp-Apim-Subscription-Key': key },
    body: form,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new ProviderError(`${res.status}: ${await res.text()}`, res.status);
  const data = (await res.json()) as { combinedPhrases?: Array<{ text?: string }> };
  return (data.combinedPhrases ?? []).map((p) => p.text ?? '').join(' ').replace(/\s+/g, ' ').trim();
}
