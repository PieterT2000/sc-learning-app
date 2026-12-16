/**
 * Puts the differences between the answer and what was said into sentences that
 * make sense heard rather than seen. The neighbouring words come too: "You said
 * “covenant of life” instead of “covenant of grace”", not "life" for "grace".
 * A quote never reaches past the answer's punctuation, which separates ideas.
 */
import { SKIPPED_IN_BRONZE } from './scoringConfig';
import { STRESS_OPEN, STRESS_CLOSE } from './speechPauses';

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
const bare = (d: Diff) => d.word.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
const join = (words: Diff[]) => words.map(bare).join(' ');
/**
 * A quote with the words that differ marked for stress. Nothing is marked when
 * the whole quote differs, as there is nothing to set it against.
 */
const quote = (words: Diff[]) => {
  const partly = words.some((d) => d.op === 0);
  return words
    .map((d, i) => {
      if (!partly || d.op === 0) return bare(d);
      const opens = i === 0 || words[i - 1].op === 0;
      const closes = i === words.length - 1 || words[i + 1].op === 0;
      return `${opens ? STRESS_OPEN : ''}${bare(d)}${closes ? STRESS_CLOSE : ''}`;
    })
    .join(' ');
};
const beginning = (words: Diff[]) => join(words.slice(0, 3));
/** Whether the answer has a comma, full stop or the like after this word. */
const endsClause = (d: Diff) => d.op !== 1 && /[,;:.!?]["'”’)]*$/.test(d.word);

export function findCorrections(diffs: Diff[]): Correction[] {
  // Differences only a word apart are told together, so phrases don't overlap,
  // unless there is punctuation between them.
  const runs: Array<[number, number]> = [];
  diffs.forEach((d, i) => {
    if (d.op === 0) return;
    const last = runs[runs.length - 1];
    const joins =
      last &&
      // Side by side they are one change ("life," for "grace,").
      (i - last[1] === 1 || (i - last[1] === 2 && !diffs.slice(last[1], i).some(endsClause)));
    if (joins) last[1] = i;
    else runs.push([i, i]);
  });

  /** Matching words before a run, back to the first one that says something. */
  const wordsBefore = (start: number) => {
    const words: Diff[] = [];
    for (let i = start - 1; diffs[i]?.op === 0 && !endsClause(diffs[i]); i--) {
      words.unshift(diffs[i]);
      if (carries(diffs[i]) || words.length === MAX_CONTEXT) break;
    }
    return words;
  };

  /**
   * Matching words after a run. When the run opens its clause, the rest of the
   * clause if it is short enough to quote; otherwise out to the first word that
   * says something.
   */
  const wordsAfter = (start: number, end: number) => {
    const inside = diffs.slice(start, end + 1).filter((d) => d.op !== 1);
    if (inside.length && endsClause(inside[inside.length - 1])) return [];

    const rest: Diff[] = [];
    let i = end + 1;
    for (; diffs[i]?.op === 0; i++) {
      rest.push(diffs[i]);
      if (endsClause(diffs[i])) break;
    }
    const opensClause = start === 0 || endsClause(diffs[start - 1]);
    const wholeClause = i >= diffs.length || endsClause(diffs[i]);
    if (opensClause && wholeClause && inside.length + rest.length <= MAX_PHRASE) return rest;

    const first = rest.findIndex(carries);
    return rest.slice(0, Math.min(first === -1 ? rest.length : first + 1, MAX_CONTEXT));
  };

  return runs.map(([start, end]) => {
    const inside = diffs.slice(start, end + 1);
    const removed = inside.filter((d) => d.op === -1);
    const added = inside.filter((d) => d.op === 1);
    const onlyRemoved = removed.length === inside.length;
    const onlyAdded = added.length === inside.length;

    const before = wordsBefore(start);
    // What follows is needed too when the words before don't pin the place down.
    const needsAfter =
      onlyRemoved || onlyAdded || before.length === 0 || ![...removed, ...added].some(carries);
    const after = needsAfter ? wordsAfter(start, end) : [];
    // With a whole clause added or left out there is nothing beside it to quote.
    const alone = before.length === 0 && after.length === 0;
    const follows = before.length ? join(before) : start > 0 ? join([diffs[start - 1]]) : '';

    const expected = [...before, ...inside.filter((d) => d.op !== 1), ...after];
    const said = [...before, ...inside.filter((d) => d.op !== -1), ...after];

    let sentence: string;
    if (onlyRemoved) {
      sentence =
        removed.length > MAX_QUOTED
          ? `You left out the part beginning “${beginning(removed)}”.`
          : alone
            ? `You left out “${join(removed)}”.`
            : `You left out “${join(removed)}” in “${quote(expected)}”.`;
    } else if (onlyAdded) {
      sentence =
        added.length > MAX_QUOTED
          ? `You added some words ${follows ? `after “${follows}”` : 'at the start'}.`
          : alone && follows
            ? `You added “${join(added)}” after “${follows}”.`
            : `You added “${join(added)}” in “${quote(said)}”.`;
    } else {
      sentence =
        expected.length > MAX_PHRASE || said.length > MAX_PHRASE || said.length === 0
          ? `The part beginning “${beginning(expected)}” came out differently.`
          : `You said “${quote(said)}” instead of “${quote(expected)}”.`;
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
