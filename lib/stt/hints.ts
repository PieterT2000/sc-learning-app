import { hardWordsFor } from '../scoring';
import seed from '../seed.json';

/**
 * Nudges speech-to-text towards the catechism's old words. Used as Whisper's
 * `prompt` by /api/transcribe and by the speech-to-text lab (/dev/stt).
 */
export const ARCHAIC_PROMPT =
  'Westminster Shorter Catechism. Archaic English: thou shalt, doth, maketh, ' +
  'continueth, applieth, effectual calling, sanctification, justification, ' +
  'imputed, pardoneth, accepteth, requireth, communicateth, teacheth, thine, ' +
  'therein, thereof, whereby, wherein, unto. An estate, that estate, the estate.';

/** The same idea as a list, for services that take phrases instead of a prompt. */
const ARCHAIC_PHRASES = [
  'Westminster Shorter Catechism',
  'thou shalt',
  'doth',
  'maketh',
  'continueth',
  'applieth',
  'effectual calling',
  'sanctification',
  'justification',
  'imputed',
  'pardoneth',
  'accepteth',
  'requireth',
  'communicateth',
  'teacheth',
  'thine',
  'therein',
  'thereof',
  'whereby',
  'wherein',
  'whereinto',
  'unto',
  'estate',
  'an estate',
];

/** The prompt for one question: the general words, then that answer's unusual ones. */
export function promptFor(questionId: number): string {
  const hints = hardWordsFor(questionId);
  return hints.length ? `${ARCHAIC_PROMPT} Vocabulary: ${hints.join(', ')}.` : ARCHAIC_PROMPT;
}

/** Phrases to bias towards for one question (the general words plus that answer's own). */
export function phrasesFor(questionId: number): string[] {
  return [...new Set([...ARCHAIC_PHRASES, ...hardWordsFor(questionId)])];
}

/**
 * What a service is told beforehand: nothing, the old words, or the whole answer (what the app sends). In the lab, the
 * whole answer fixed misheard words without making Cloudflare turn deliberate mistakes into the right answer.
 */
export type HintMode = 'none' | 'words' | 'answer';

const answerTo = (questionId: number) => seed.find((q) => q.id === questionId)?.answer ?? '';

export const promptIn = (mode: HintMode, questionId: number): string | undefined =>
  mode === 'none' ? undefined : mode === 'answer' ? answerTo(questionId) || ARCHAIC_PROMPT : promptFor(questionId);

export const phrasesIn = (mode: HintMode, questionId: number): string[] | undefined =>
  mode === 'none' ? undefined : mode === 'answer' ? answerTo(questionId).split(/[,;.]\s*/).filter(Boolean) : phrasesFor(questionId);
