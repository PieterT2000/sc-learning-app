import { wordLevelDiff } from './wordDiff';
import { SKIPPED_IN_BRONZE } from './scoringConfig';

/**
 * Speech-to-text often writes an old word as others that sound the same ("where into", "were in to"). This compares
 * by sound, so those needn't be listed one by one.
 */

/** A word's sounds, every vowel counting as the same one: "whereinto" and "wear onto" both give "waranta". "th" stays its own sound, so "requires" isn't "requireth". */
export function soundKey(text: string): string {
  const s = text.toLowerCase().replace(/[^a-z]/g, '');
  return (
    s
      .replace(/^wh|^w(?!r)/, 'W')
      .replace(/^h/, 'H')
      .replace(/([^aeiou])e$/, '$1') // silent
      .replace(/^wr/, 'r')
      .replace(/^kn/, 'n')
      .replace(/tch|ch/g, 'C')
      .replace(/[tsc]i(?=on|an|ou)|sh/g, 'X')
      .replace(/th/g, '0')
      .replace(/ph/g, 'f')
      .replace(/gh/g, '')
      .replace(/dg|g(?=[eiy])|j/g, 'J')
      .replace(/c(?=[eiy])|z/g, 's')
      .replace(/ck|c|q/g, 'k')
      .replace(/x/g, 'ks')
      .replace(/ng/g, 'n')
      .replace(/[wh]/g, '')
      .replace(/[aeiouy]+/g, 'a')
      .replace(/(.)\1+/g, '$1')
      .toLowerCase()
  );
}

/** Shorter words have too many real words that sound close: "fell" and "fall", "sin" and "son". */
const MIN_CONSONANTS = 3;

const letters = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Puts the answer's own word where the same sound, or the same letters spaced differently, was written another way.
 * Only for words of the answer that are otherwise missing, and by sound only for the `hard` ones, so an everyday word
 * swapped for another ("persons" for "presence") still counts. `keep` says which heard words must never be absorbed.
 */
export function fixSoundAlikes(spoken: string, answer: string, hard: (word: string) => boolean, keep: (word: string) => boolean): string {
  const said = spoken.split(/\s+/).filter(Boolean);
  const wanted = answer.split(/[\s-]+/).filter((w) => letters(w));
  const has = (words: string[]) =>
    said.some((_, i) => words.every((w, j) => letters(said[i + j] ?? '') === letters(w)));

  for (const size of [1, 2]) {
    for (let a = 0; a + size <= wanted.length; a++) {
      const words = wanted.slice(a, a + size);
      if (has(words)) continue;
      const spelled = letters(words.join(''));
      const sound = soundKey(spelled);
      const bySound = size === 1 && hard(spelled) && sound.replace(/a/g, '').length >= MIN_CONSONANTS;
      const alike = (heard: string) => letters(heard) === spelled || (bySound && soundKey(heard) === sound);
      for (const n of [1, 2, 3]) {
        const at = said.findIndex(
          (_, i) => i + n <= said.length && !said.slice(i, i + n).some(keep) && alike(said.slice(i, i + n).join(''))
        );
        if (at === -1) continue;
        const after = said[at + n - 1].match(/[^a-z0-9]*$/i)![0];
        said.splice(at, n, ...words.slice(0, -1), words[size - 1].replace(/[^a-z0-9]*$/i, '') + after);
        break;
      }
    }
  }
  return said.join(' ');
}

// --- out-of-place words -------------------------------------------------------

/**
 * How different two sounds may be, from 0 (the same) to 1. One word heard for one word is held to a tighter limit, as
 * that is how a real slip looks ("imparted" for "imputed"). Speech-to-text also moves the gaps between words
 * ("the lateral" for "all actual"), which people don't.
 */
const MAX_ONE_WORD = 0.12;
const MAX_MORE_WORDS = 0.42;
/** The rest of the answer must be nearly all right, so what was meant is clear. */
const MIN_RIGHT = 0.8;

const SOUND_GROUPS = ['tdkpbg', 's0fxcjv', 'lrnm'];
const group = (sound: string) => SOUND_GROUPS.findIndex((g) => g.includes(sound));
/** Vowels and "r" are the sounds most easily lost. */
const weight = (sound: string) => (sound === 'a' ? 0.2 : sound === 'r' ? 0.5 : 1);
const change = (a: string, b: string) => (a === b ? 0 : a === 'a' || b === 'a' ? 1.2 : group(a) === group(b) ? 0.5 : 1);

/** Edit distance between two sound keys, as a share of the longer one. */
function soundDistance(a: string, b: string): number {
  let row = [0];
  for (const y of b) row.push(row[row.length - 1] + weight(y));
  const whole = row[row.length - 1];
  for (const x of a) {
    const next = [row[0] + weight(x)];
    [...b].forEach((y, j) => next.push(Math.min(row[j + 1] + weight(x), next[j] + weight(y), row[j] + change(x, y))));
    row = next;
  }
  return row[row.length - 1] / Math.max(whole, [...a].reduce((sum, x) => sum + weight(x), 0));
}

/** Common endings, left out so that "destruction" isn't close to "corruption" for its ending alone. */
const ENDING = /(tions?|sions?|ness|ments?|eth|ed|ing|ly|ity|ances?|ences?|ous|ful|s)$/;

function phraseSound(words: string[]): string {
  const all = words.map(letters);
  const last = all[all.length - 1].replace(ENDING, '');
  if (last.length >= 3) all[all.length - 1] = last;
  return soundKey(all.join(''));
}

function couldBe(meant: string[], heard: string[]): boolean {
  const sound = phraseSound(meant);
  if (soundKey(meant.join('')).replace(/a/g, '').length < 4) return false;
  const limit = meant.length === 1 && heard.length === 1 ? MAX_ONE_WORD : MAX_MORE_WORDS;
  // A small word at the front is often only the end of the word before.
  const ways = heard.length > 1 && SKIPPED_IN_BRONZE.has(letters(heard[0])) ? [heard, heard.slice(1)] : [heard];
  return ways.some((words) => soundDistance(sound, phraseSound(words)) <= limit);
}

/**
 * Puts the answer's own words where speech-to-text wrote something roughly like them that has no place in the
 * catechism ("the lateral" for "all actual"). `known` says which words do have one: those, and accepted substitutes, are
 * what people say when they slip, so they still count against them.
 */
export function fixOutOfPlace(
  spoken: string,
  answer: string,
  keyOf: (word: string) => string,
  known: (word: string) => boolean,
  keep: (word: string) => boolean
): string {
  const { diffs } = wordLevelDiff(answer, spoken, keyOf);
  const right = diffs.filter((d) => d.op === 0).length;
  if (right < MIN_RIGHT * diffs.filter((d) => d.op !== 1).length) return spoken;

  const out: string[] = [];
  for (let i = 0; i < diffs.length; ) {
    if (diffs[i].op === 0) {
      out.push(diffs[i++].word);
      continue;
    }
    const from = i;
    while (i < diffs.length && diffs[i].op !== 0) i++;
    const gap = diffs.slice(from, i);
    const meant = gap.filter((d) => d.op === -1).map((d) => d.word);
    const heard = gap.filter((d) => d.op === 1).map((d) => d.word);
    const forgive =
      meant.length > 0 && meant.length <= 3 && heard.length > 0 && heard.length <= 4 &&
      heard.some((w) => !known(w)) && !heard.some(keep) && couldBe(meant, heard);
    out.push(...(forgive ? meant : heard));
  }
  return out.join(' ');
}
