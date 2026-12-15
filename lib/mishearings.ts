import data from './mishearingDictionary.json';

/** A word with its punctuation split off, so "sick," keeps its comma when fixed. */
export function splitWord(token: string): { pre: string; core: string; post: string } {
  const m = token.match(/^([^A-Za-z0-9'’]*)(.*?)([^A-Za-z0-9'’]*)$/)!;
  return { pre: m[1], core: m[2], post: m[3] };
}

const key = (w: string) => w.toLowerCase().replace(/’/g, "'");

/**
 * The right words to offer for a word the user said, for this question's answer
 * (see mishearingDictionary.json for the rule). Empty when the word isn't a likely mishearing.
 */
export function suggestionsFor(word: string, answer: string): string[] {
  const heard = key(splitWord(word).core);
  if (!heard) return [];
  const answerWords = new Set(answer.split(/\s+/).map((w) => key(splitWord(w).core)));
  if (answerWords.has(heard)) return [];
  return data.words
    .filter(([right, ...wrong]) => wrong.includes(heard) && answerWords.has(right))
    .map(([right]) => right);
}

/** Puts `replacement` in place of the word in `token`, keeping punctuation and a capital. */
export function replaceWord(token: string, replacement: string): string {
  const { pre, core, post } = splitWord(token);
  const capital = core[0] && core[0] !== core[0].toLowerCase();
  const word = capital ? replacement[0].toUpperCase() + replacement.slice(1) : replacement;
  return pre + word + post;
}

export const MISHEARING_LISTS = data.words;
