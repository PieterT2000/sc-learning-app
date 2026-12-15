/**
 * Puts the differences between the answer and what was said into sentences that
 * make sense heard rather than seen. The neighbouring words come too: "You said
 * “covenant of life” instead of “covenant of grace”", not "life" for "grace".
 */
import { SKIPPED_IN_BRONZE } from './scoringConfig';

type Diff = { op: -1 | 0 | 1; word: string };

export interface Correction {
  sentence: string;
  /** The answer's words that weren't said, as bare lower-case letters. */
  answerWords: string[];
  /** Other words were said in their place, and both are short enough to quote. */
  swapped: boolean;
}

/** Most matching words taken from either side of a difference. */
const MAX_CONTEXT = 3;
/** A phrase longer than this isn't quoted whole. */
const MAX_PHRASE = 8;
/** More added or left-out words than this aren't quoted whole. */
const MAX_QUOTED = 4;

const key = (raw: string) => raw.toLowerCase().replace(/[^a-z0-9]/g, '');
/** A word that says something, unlike "of" or "his". */
const carries = (d: Diff) => !SKIPPED_IN_BRONZE.has(key(d.word));
const join = (words: Diff[]) =>
  words.map((d) => d.word.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '')).join(' ');
const beginning = (words: Diff[]) => join(words.slice(0, 3));

export function findCorrections(diffs: Diff[]): Correction[] {
  // Differences only a word apart are told together, so phrases don't overlap.
  const runs: Array<[number, number]> = [];
  diffs.forEach((d, i) => {
    if (d.op === 0) return;
    const last = runs[runs.length - 1];
    if (last && i - last[1] <= 2) last[1] = i;
    else runs.push([i, i]);
  });

  /** Matching words next to a run, out to the first one that says something. */
  const context = (from: number, step: 1 | -1) => {
    const words: Diff[] = [];
    for (let i = from; diffs[i]?.op === 0 && words.length < MAX_CONTEXT; i += step) {
      words.push(diffs[i]);
      if (carries(diffs[i])) break;
    }
    return step < 0 ? words.reverse() : words;
  };

  return runs.map(([start, end]) => {
    const inside = diffs.slice(start, end + 1);
    const removed = inside.filter((d) => d.op === -1);
    const added = inside.filter((d) => d.op === 1);
    const onlyRemoved = removed.length === inside.length;
    const onlyAdded = added.length === inside.length;

    const before = context(start - 1, -1);
    // What follows is needed too when the words before don't pin the place down.
    const needsAfter =
      onlyRemoved || onlyAdded || before.length === 0 || ![...removed, ...added].some(carries);
    const after = needsAfter ? context(end + 1, 1) : [];

    const expected = [...before, ...inside.filter((d) => d.op !== 1), ...after];
    const said = [...before, ...inside.filter((d) => d.op !== -1), ...after];

    let sentence: string;
    if (onlyRemoved) {
      sentence =
        removed.length > MAX_QUOTED
          ? `You left out the part beginning “${beginning(removed)}”.`
          : `You left out “${join(removed)}” in “${join(expected)}”.`;
    } else if (onlyAdded) {
      sentence =
        added.length > MAX_QUOTED
          ? `You added some words ${before.length ? `after “${join(before)}”` : 'at the start'}.`
          : `You added “${join(added)}” in “${join(said)}”.`;
    } else {
      sentence =
        expected.length > MAX_PHRASE || said.length > MAX_PHRASE || said.length === 0
          ? `The part beginning “${beginning(expected)}” came out differently.`
          : `You said “${join(said)}” instead of “${join(expected)}”.`;
    }

    return {
      sentence,
      answerWords: removed.map((d) => key(d.word)),
      // A real swap has a word that says something on both sides, so a run of
      // left-out words with a stray "and" in it doesn't count.
      swapped:
        removed.some(carries) &&
        added.some(carries) &&
        removed.length <= MAX_QUOTED &&
        added.length <= MAX_QUOTED &&
        expected.length <= MAX_PHRASE &&
        said.length <= MAX_PHRASE,
    };
  });
}
