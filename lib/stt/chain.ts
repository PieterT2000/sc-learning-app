// Which speech-to-text services /api/transcribe tries, and in what order. Kept
// free of network code so lib/stt/chain.selftest.ts can check it with fake services.
import type { ProviderId, ProviderResult } from './providers';

/**
 * Spoken answers: OpenAI first (it caught the old words best in testing), Groq
 * behind it. A service with no key set is skipped, so a site with only the Groq
 * key behaves as it always did.
 */
export const DEFAULT_ANSWER_CHAIN: ProviderId[] = ['openai-gpt-transcribe', 'groq-large-v3'];

/**
 * The short checks for "Submit", "Skip" and so on, which are many and tiny: the
 * free Groq model first, OpenAI's cheapest model once Groq's daily allowance is used.
 */
export const DEFAULT_TRIGGER_CHAIN: ProviderId[] = ['groq-turbo', 'openai-gpt-4o-mini-transcribe'];

/** A comma-separated list from an environment variable. Unknown names are dropped; nothing usable gives the default. */
export function parseChain(
  value: string | undefined,
  known: readonly ProviderId[],
  fallback: ProviderId[]
): ProviderId[] {
  const ids = (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is ProviderId => (known as readonly string[]).includes(s));
  return ids.length ? ids : fallback;
}

/** How long a service that said "rate limited" goes to the back of the line. */
export const COOLDOWN_MS = 2 * 60 * 1000;

/**
 * Remembers which services were rate limited a moment ago, so the next request
 * doesn't wait for the same refusal again (Groq takes about 3 seconds to say no).
 * Kept in the server's memory: each instance learns for itself, which is enough.
 */
export function createCooldown(ms: number = COOLDOWN_MS, now: () => number = Date.now) {
  const until = new Map<ProviderId, number>();
  return {
    cooling: (id: ProviderId) => (until.get(id) ?? 0) > now(),
    mark: (id: ProviderId) => void until.set(id, now() + ms),
  };
}
export type Cooldown = ReturnType<typeof createCooldown>;

export interface ChainOutcome {
  /** The first service that answered, or null if none did. */
  answered: ProviderResult | null;
  /** The services that failed before it (or all of them). */
  failed: ProviderResult[];
}

/**
 * Tries each configured service in turn, moving on after any failure (a 429, a
 * 5xx, a timeout). Services that were rate limited a moment ago are tried last,
 * not skipped, so a service that has recovered is still found.
 */
export async function runChain(
  ids: ProviderId[],
  isConfigured: (id: ProviderId) => boolean,
  run: (id: ProviderId) => Promise<ProviderResult>,
  cooldown?: Cooldown
): Promise<ChainOutcome> {
  const usable = ids.filter(isConfigured);
  const order = cooldown
    ? [...usable.filter((id) => !cooldown.cooling(id)), ...usable.filter((id) => cooldown.cooling(id))]
    : usable;
  const failed: ProviderResult[] = [];
  for (const id of order) {
    const result = await run(id);
    if (!result.error) return { answered: result, failed };
    if (result.status === 429) cooldown?.mark(id);
    failed.push(result);
  }
  return { answered: null, failed };
}

/**
 * The status to give the app when no service answered: 429 only if every one was rate limited,
 * 400 only if every one refused the recording itself (the app then asks again instead of giving up on speech).
 */
export function failureStatus(failed: ProviderResult[]): number {
  if (failed.length === 0) return 500; // nothing was configured
  if (failed.every((f) => f.status === 429)) return 429;
  if (failed.every((f) => f.status === 400 && refusedTheAudio(f.error))) return 400;
  return 502;
}

/**
 * A 400 that is about the recording itself ("Invalid file format", "could not process file", "Audio file
 * might be corrupted"), not about how the request is set up (a retired model, a bad setting), which would
 * fail every answer and should turn speech off rather than ask again each time.
 */
export const refusedTheAudio = (error = '') => /\b(file|audio|media|corrupt\w*|decod\w*)\b/i.test(error);
