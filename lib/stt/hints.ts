import type { CatechismId } from '../catechism';
import { hardWordsFor } from '../scoring';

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
export function promptFor(questionId: number, which: CatechismId = 'shorter'): string {
  const hints = hardWordsFor(questionId, which);
  const general = which === 'larger' ? ARCHAIC_PROMPT.replace('Shorter', 'Larger') : ARCHAIC_PROMPT;
  return hints.length ? `${general} Vocabulary: ${hints.join(', ')}.` : general;
}

/** Phrases to bias towards for one question (the general words plus that answer's own). */
export function phrasesFor(questionId: number, which: CatechismId = 'shorter'): string[] {
  return [...new Set([...ARCHAIC_PHRASES, ...hardWordsFor(questionId, which)])];
}
