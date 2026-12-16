/**
 * Puts the differences between the answer and what was said into sentences that
 * make sense heard rather than seen. The neighbouring words come too: "You said
 * “covenant of life” instead of “covenant of grace”", not "life" for "grace".
 * A quote never reaches past the answer's punctuation, which separates ideas,
 * except to tell neighbouring phrases together. A short phrase is quoted whole.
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
/**
 * A phrase (punctuation to punctuation) of up to this many words is quoted whole
 * when something in it differs.
 */
const MAX_WHOLE_PHRASE = 12;
/** The longest quote built around a difference in a longer phrase. */
const MAX_PHRASE = 8;
/** More added or left-out words than this aren't quoted whole. */
const MAX_QUOTED = 4;

const key = (raw: string) => raw.toLowerCase().replace(/[^a-z0-9]/g, '');
/** A word that says something, unlike "of" or "his". */
const carries = (d: Diff) => !SKIPPED_IN_BRONZE.has(key(d.word));
const join = (words: Diff[]) =>
  words.map((d) => d.word.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '')).join(' ');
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

  /** One correction: the differences from `start` to `end`, quoted with `before` and `after`. */
  const tell = (start: number, end: number, before: Diff[], after: Diff[], limit: number) => {
    const inside = diffs.slice(start, end + 1);
    const removed = inside.filter((d) => d.op === -1);
    const added = inside.filter((d) => d.op === 1);
    const onlyRemoved = removed.length === inside.length;
    const onlyAdded = added.length === inside.length;
    // With a whole clause added or left out there is nothing beside it to quote.
    const alone = before.length === 0 && after.length === 0;
    const follows = before.length ? join(before.slice(-MAX_CONTEXT)) : start > 0 ? join([diffs[start - 1]]) : '';

    const expected = [...before, ...inside.filter((d) => d.op !== 1), ...after];
    const said = [...before, ...inside.filter((d) => d.op !== -1), ...after];

    let sentence: string;
    if (onlyRemoved) {
      sentence =
        removed.length > MAX_QUOTED
          ? `You left out the part beginning “${beginning(removed)}”.`
          : alone
            ? `You left out “${join(removed)}”.`
            : `You left out “${join(removed)}” in “${join(expected)}”.`;
    } else if (onlyAdded) {
      sentence =
        added.length > MAX_QUOTED
          ? `You added some words ${follows ? `after “${follows}”` : 'at the start'}.`
          : alone && follows
            ? `You added “${join(added)}” after “${follows}”.`
            : `You added “${join(added)}” in “${join(said)}”.`;
    } else {
      sentence =
        expected.length > limit || said.length > limit || said.length === 0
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
        expected.length <= limit &&
        said.length <= limit,
    };
  };

  const phrases = shortPhrases(diffs).filter(([from, to]) =>
    // A difference running over into a longer phrase is told the short way.
    runs.every(([start, end]) => end < from || start > to || (start >= from && end <= to))
  );
  const whole = phrases.map(([from, to]) => {
    const changed = diffs.map((d, i) => (i >= from && i <= to && d.op !== 0 ? i : -1)).filter((i) => i >= 0);
    const [start, end] = [changed[0], changed[changed.length - 1]];
    const told = tell(start, end, diffs.slice(from, start), diffs.slice(end + 1, to + 1), MAX_WHOLE_PHRASE);
    // Each swap is judged on its own, so telling several together doesn't hide them.
    const swapped = runs
      .filter(([first, last]) => first >= from && last <= to)
      .some(([first, last]) => tell(first, last, [], [], MAX_WHOLE_PHRASE).swapped);
    return { at: start, ...told, swapped };
  });
  const short = runs
    .filter(([start]) => !phrases.some(([from, to]) => start >= from && start <= to))
    .map(([start, end]) => {
      const before = wordsBefore(start);
      const changed = diffs.slice(start, end + 1);
      // What follows is needed too when the words before don't pin the place down.
      const needsAfter =
        changed.every((d) => d.op === -1) ||
        changed.every((d) => d.op === 1) ||
        before.length === 0 ||
        !changed.some((d) => d.op !== 0 && carries(d));
      return { at: start, ...tell(start, end, before, needsAfter ? wordsAfter(start, end) : [], MAX_PHRASE) };
    });

  return [...whole, ...short].sort((a, b) => a.at - b.at).map(({ at, ...correction }) => correction);
}

/**
 * The index ranges of phrases that have a difference and are short enough to
 * quote whole. Neighbouring ones are taken together while they still fit.
 */
function shortPhrases(diffs: Diff[]): Array<[number, number]> {
  const phrases: Array<[number, number]> = [];
  let from = 0;
  let waiting = false; // a clause ended on a left-out word, so what replaced it is still to come
  diffs.forEach((d, i) => {
    if (!endsClause(d) && !(waiting && d.op === 1)) return;
    waiting = d.op !== 0 && diffs[i + 1]?.op === 1;
    if (waiting) return;
    phrases.push([from, i]);
    from = i + 1;
  });
  if (from < diffs.length) {
    // Words added after the answer's last full stop belong to its last phrase.
    const extra = diffs.slice(from).every((d) => d.op === 1);
    if (extra && phrases.length) phrases[phrases.length - 1][1] = diffs.length - 1;
    else phrases.push([from, diffs.length - 1]);
  }

  const differs = ([a, b]: [number, number]) => diffs.slice(a, b + 1).some((d) => d.op !== 0);
  const fits = ([a, b]: [number, number]) => {
    const words = diffs.slice(a, b + 1);
    return [1, -1].every((skip) => words.filter((d) => d.op !== skip).length <= MAX_WHOLE_PHRASE);
  };
  const found: Array<[number, number]> = [];
  for (const phrase of phrases.filter(differs)) {
    const last = found[found.length - 1];
    if (last && last[1] + 1 === phrase[0] && fits([last[0], phrase[1]])) last[1] = phrase[1];
    else if (fits(phrase)) found.push([...phrase]);
  }
  return found;
}
