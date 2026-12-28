/**
 * Grades a spoken or typed answer against the grading dictionary
 * (gradingDictionary.json). Every answer gets the highest grade it reaches:
 *
 *   gold   - "Word perfect": every word of the answer, in order
 *   silver - "Almost there": the catechism's own key words, in order
 *   bronze - "Getting there": every key idea but one (or the only one), in any order and any accepted words
 *   none   - more key ideas are missing
 */
import dictionary from './gradingDictionary.json';
import larger from './gradingDictionary-larger.json';
import { catechism, type CatechismId } from './catechism';
import { wordLevelDiff } from './wordDiff';
import { findCorrections, type Correction } from './corrections';
import {
  SKIPPED_IN_BRONZE,
  NEGATIONS,
  FILLERS,
  MAX_LISTED_MISSING,
  MAX_SPOKEN_CORRECTIONS,
  ANSWER_AS_FEEDBACK_SHARE,
} from './scoringConfig';

import { LEVEL_RANK, type Level } from './levels';
export { LEVEL_BLURBS, LEVEL_LABELS, LEVEL_RANK, type Level } from './levels';

export interface Idea {
  idea: string;
  /** Each list is required. First entry is the catechism's wording; the rest count for Bronze. */
  words: string[][];
}

export type WordOp = -1 | 0 | 1; // -1 missing, 0 correct, 1 extra

export interface Grade {
  level: Level;
  ideasCovered: number;
  ideasTotal: number;
  /** Required words with no acceptable match at all. */
  missingWords: string[];
  /** The key ideas not covered, by name. */
  missingIdeas: string[];
  /** So much is missing that the answer itself is the feedback. */
  answerAsFeedback: boolean;
  /** Where an accepted substitute was used instead of the catechism's word. */
  swaps: Array<{ expected: string; said: string }>;
  /** Every one of the catechism's key words was said, but not in its order. */
  outOfOrder: boolean;
  /** A "not" or "never" was added, which turns the meaning round. */
  negated: boolean;
  /** What kept it from word-perfect, as sentences to be read out. Empty at Gold. */
  wordChanges: string;
  /** Word-level green/red diff against the answer. */
  diffs: Array<{ op: WordOp; word: string }>;
  /**
   * Human-readable explanation. `gradeAnswer` fills this with a deterministic
   * template; the hybrid feedback layer (lib/feedbackClient.ts) may replace it
   * with an LLM-phrased version built from the same facts.
   */
  feedback: string;
}

// --- words ------------------------------------------------------------------

const strip = (raw: string) => raw.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Maps every other written form in a group to the first. */
function formMap(groups: string[][]): Map<string, string> {
  return new Map(
    groups.flatMap(([main, ...others]) => others.map((o) => [strip(o), strip(main)] as const))
  );
}

const phraseRules = (groups: string[][]) =>
  groups.map(([main, ...others]) => ({
    pattern: new RegExp(`\\b(?:${others.join('|')})\\b`, 'gi'),
    main,
  }));

// Spelling and spacing are only how speech-to-text happened to write it, and
// book wording is how another printed edition has it, so none of these count.
// Old forms and modern names are different words: forgiven below Gold, but not
// for "word perfect".
const SPELLING = formMap(dictionary.sameSpelling);
const OLD_FORMS = formMap(dictionary.oldForms);
const SPACING = phraseRules([...dictionary.sameSpacing, ...dictionary.bookWording]);
const MODERN_NAMES = phraseRules(dictionary.modernNames);

const HARD_TO_HEAR = new Set(dictionary.hardToHear.map(strip));

/** The key two words are compared by for Gold: case, punctuation and spelling ignored. */
function exactKey(raw: string): string {
  const key = strip(raw);
  return SPELLING.get(key) ?? key;
}

/** The key below Gold, where old forms match modern ones too. */
function wordKey(raw: string): string {
  const key = exactKey(raw);
  return OLD_FORMS.get(key) ?? key;
}

interface Word {
  raw: string;
  key: string;
}

function toWords(text: string, keyOf: (raw: string) => string = wordKey): Word[] {
  let out = (text ?? '').replace(/-/g, ' ').replace(/&/g, ' and ');
  const rules = keyOf === exactKey ? SPACING : [...SPACING, ...MODERN_NAMES];
  for (const { pattern, main } of rules) out = out.replace(pattern, main);
  return out
    .split(/\s+/)
    .map((raw) => ({ raw, key: keyOf(raw) }))
    .filter((w) => w.key);
}

const phrasePattern = (phrase: string, flags: string) =>
  new RegExp(`\\b${phrase.replace(/'/g, "['’]?").replace(/\s+/g, '[\\s,-]+')}\\b`, flags);

/**
 * Puts right what speech-to-text writes for a word it struggles with ("fool"
 * for "fall"). Only for a word this answer has, and never a variant the answer
 * itself uses, so a real "full" is left alone.
 */
function fixMisheard(spoken: string, answer: string): string {
  const inAnswer = (phrase: string) => phrasePattern(phrase, 'i').test(answer);
  let out = spoken ?? '';
  for (const [right, ...heard] of dictionary.misheard) {
    if (!inAnswer(right)) continue;
    for (const phrase of heard) {
      if (!inAnswer(phrase)) out = out.replace(phrasePattern(phrase, 'gi'), right);
    }
  }
  return out;
}

/** Whether a and b differ by no more than one letter added, dropped or changed. */
function oneLetterApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const skipA = a.length >= b.length ? 1 : 0;
  const skipB = b.length >= a.length ? 1 : 0;
  return a.slice(i + skipA) === b.slice(i + skipB);
}

/**
 * Tidy what was said before comparing it: drop "um" and stutters, and forgive
 * a one-letter slip in the old or unusual words speech-to-text struggles with.
 */
function tidy(said: Word[], answer: Word[]): Word[] {
  const answerKeys = new Set(answer.map((w) => w.key));
  const difficult = answer.filter((w) => w.key.length >= 6 && HARD_TO_HEAR.has(w.key));
  return said
    .filter((w) => !FILLERS.has(w.key))
    .map((w) =>
      answerKeys.has(w.key) ? w : (difficult.find((d) => oneLetterApart(w.key, d.key)) ?? w)
    )
    .filter((w, i, all) => i === 0 || w.key !== all[i - 1].key);
}

// --- loose (Bronze) matching ------------------------------------------------

/** Crude word-ending removal, applied to both sides so only equality matters. */
function stem(key: string): string {
  let s = key;
  const ending = s.match(/(ing|eth|ed|es|s)$/);
  if (ending && s.length - ending[0].length >= 3) s = s.slice(0, -ending[0].length);
  if (s.length > 3) s = s.replace(/e$/, '');
  return s.replace(/y$/, 'i').replace(/([b-df-hj-np-tv-z])\1$/, '$1');
}

const SYNONYM = new Map<string, string>();
for (const group of dictionary.bronzeSynonyms) {
  for (const word of group) SYNONYM.set(stem(wordKey(word)), stem(wordKey(group[0])));
}

const looseKey = (key: string) => SYNONYM.get(stem(key)) ?? stem(key);
const looseKeys = (words: Word[]) =>
  words.filter((w) => !SKIPPED_IN_BRONZE.has(w.key)).map((w) => looseKey(w.key));

/** Index just past the first run of `needle` in `hay` at or after `from`, else -1. */
function find(hay: string[], needle: string[], from = 0): number {
  if (needle.length === 0) return -1;
  for (let i = from; i + needle.length <= hay.length; i++) {
    if (needle.every((k, j) => hay[i + j] === k)) return i + needle.length;
  }
  return -1;
}

/** Whether the phrases turn up in `text` one after another, in this order. */
export function inOrder(phrases: string[], text: string): boolean {
  const hay = toWords(text).map((w) => w.key);
  let at = 0;
  for (const phrase of phrases) {
    at = find(hay, toWords(phrase).map((w) => w.key), at);
    if (at === -1) return false;
  }
  return true;
}

// --- grading ----------------------------------------------------------------

const ENTRIES = new Map(dictionary.questions.map((q) => [q.id, q]));
const LARGER = new Map(larger.questions.map((q) => [q.id, q]));
const entryFor = (id: number, which: CatechismId) => (which === 'larger' ? LARGER : ENTRIES).get(id);

const POINT = /(^|\s)(\d+)\.\s+(?=(\S+))/g;
const POINT_NAMES = [
  ['1', 'one', 'first', 'firstly'],
  ['2', 'two', 'second', 'secondly'],
  ['3', 'three', 'third', 'thirdly'],
  ['4', 'four', 'fourth', 'fourthly'],
  ['5', 'five', 'fifth', 'fifthly'],
  ['6', 'six', 'sixth', 'sixthly'],
  ['7', 'seven', 'seventh', 'seventhly'],
  ['8', 'eight', 'eighth', 'eighthly'],
];

/** An answer without the numbers of its points ("1. That the law is perfect..."), which needn't be said. */
export const withoutNumbers = (answer: string) => answer.replace(POINT, '$1');

/**
 * What was said, without the numbers of the answer's points: "one", "first", "number one" or "1." straight before
 * the word that point starts with. Each is taken out once, in order, so the same word elsewhere is left alone.
 */
function withoutSaidNumbers(said: string, answer: string): string {
  let done = '';
  let rest = said;
  for (const [, , n, next] of answer.matchAll(POINT)) {
    const names = POINT_NAMES[Number(n) - 1];
    if (!names) continue;
    const m = rest.match(new RegExp(`\\b(?:(?:number|point|rule)\\s+)?(?:${names.join('|')})\\b[.,:;)]*\\s+(?=${next}\\b)`, 'i'));
    if (m?.index === undefined) continue;
    done += rest.slice(0, m.index);
    rest = rest.slice(m.index + m[0].length);
  }
  return done + rest;
}

/**
 * The old or unusual words in a question's answer, to prime speech-to-text
 * with - so that "hath" isn't written down as "has" and cost a Gold.
 */
export function hardWordsFor(questionId: number, which: CatechismId = catechism): string[] {
  const entry = entryFor(questionId, which);
  if (!entry) return [];
  const inAnswer = new Set(toWords(entry.answer, exactKey).map((w) => w.key));
  const old = dictionary.oldForms.flatMap((group) => group.slice(1));
  const names = dictionary.modernNames
    .map(([main]) => main)
    .filter((name) => entry.answer.toLowerCase().includes(name));
  // Small words like "of" aren't worth hinting.
  const misheard = dictionary.misheard
    .map(([right]) => right)
    .filter((word) => !SKIPPED_IN_BRONZE.has(word));
  return [
    ...new Set(
      [...dictionary.hardToHear, ...old, ...misheard].filter((w) => inAnswer.has(exactKey(w)))
    ),
    ...names,
  ];
}

const countNegations = (words: Word[]) => words.filter((w) => NEGATIONS.has(w.key)).length;

export function gradeAnswer(question: { id: number }, heard: string, which: CatechismId = catechism): Grade {
  const entry = entryFor(question.id, which);
  if (!entry) throw new Error(`No grading entry for question ${question.id}`);
  const answerText = withoutNumbers(entry.answer);
  const spoken = fixMisheard(withoutSaidNumbers(heard ?? '', entry.answer), answerText);
  const ideas: Idea[] = entry.ideas;

  const answer = toWords(answerText);
  const said = tidy(toWords(spoken), answer);

  // Word for word: old forms and modern names count against this.
  const exactAnswer = toWords(answerText, exactKey);
  const exactSaid = tidy(toWords(spoken, exactKey), exactAnswer);
  const { diffs } = wordLevelDiff(
    exactAnswer.map((w) => w.raw).join(' '),
    exactSaid.map((w) => w.raw).join(' '),
    exactKey
  );
  const exact = diffs.length > 0 && diffs.every((d) => d.op === 0);
  const corrections = findCorrections(diffs);

  // Idea by idea.
  const keys = said.map((w) => w.key);
  const loose = looseKeys(said);
  const missingWords: string[] = [];
  const missingIdeas: string[] = [];
  const swaps: Grade['swaps'] = [];
  let ideasCovered = 0;
  let negationsAllowed = countNegations(answer);
  let everyOwnWord = true;

  for (const idea of ideas) {
    let covered = true;
    for (const [own, ...others] of idea.words) {
      if (find(keys, toWords(own).map((w) => w.key)) !== -1) continue;
      everyOwnWord = false;
      const match = [own, ...others].find((alt) => find(loose, looseKeys(toWords(alt))) !== -1);
      if (match === undefined) {
        covered = false;
        missingWords.push(own);
      } else {
        negationsAllowed += countNegations(toWords(match));
        if (match !== own) swaps.push({ expected: own, said: match });
      }
    }
    if (covered) ideasCovered++;
    else missingIdeas.push(idea.idea);
  }

  const ownWords = ideas.flatMap((i) => i.words.map((w) => w[0]));
  const ordered = inOrder(ownWords, said.map((w) => w.raw).join(' '));
  const negated = countNegations(said) > negationsAllowed;

  let level: Level = 'none';
  if (exact) level = 'gold';
  else if (negated) level = 'none';
  else if (ordered) level = 'silver';
  // Bronze may miss one key idea, unless the answer has only one.
  else if (ideasCovered >= Math.max(1, ideas.length - 1)) level = 'bronze';

  const facts = {
    level,
    ideasCovered,
    ideasTotal: ideas.length,
    missingWords,
    missingIdeas,
    answerAsFeedback:
      level === 'none' &&
      missingIdeas.length > 0 &&
      missingIdeas.length >= Math.round(ideas.length * ANSWER_AS_FEEDBACK_SHARE),
    swaps,
    outOfOrder: everyOwnWord && !ordered,
    negated: level !== 'gold' && negated,
    wordChanges: spokenCorrections(corrections),
  };

  return { ...facts, diffs, feedback: templateFeedback(facts, entry.answer, corrections, ownWords) };
}

/** The first few corrections, then a note that there are more. */
function spokenCorrections(corrections: Correction[]): string {
  const told = corrections.slice(0, MAX_SPOKEN_CORRECTIONS).map((c) => c.sentence);
  if (corrections.length > MAX_SPOKEN_CORRECTIONS) told.push('Plus a few other small words.');
  return told.join(' ');
}

/** "The concepts of a, of b and of c were missing." */
function missingConcepts(names: string[]): string {
  const each = names.map((name) => `of ${name}`);
  return `The concepts ${each.slice(0, -1).join(', ')} and ${each[each.length - 1]} were missing.`;
}

/**
 * What to say about a grade, in fixed sentences. With no grade it names the key
 * ideas left out, not the words, or gives the answer if too much is gone.
 */
function templateFeedback(
  g: Omit<Grade, 'diffs' | 'feedback'>,
  answer: string,
  corrections: Correction[],
  ownWords: string[]
): string {
  if (g.level === 'gold') return 'Word perfect — every word of the answer.';
  if (g.level === 'silver') {
    return g.wordChanges;
  }

  // Bronze with an idea missing is told about it the same way as no grade, below.
  if (g.level === 'bronze' && !g.missingIdeas.length) {
    if (g.swaps.length) {
      const swaps = g.swaps
        .slice(0, MAX_LISTED_MISSING)
        .map((s) => `“${s.expected}” rather than “${s.said}”`)
        .join(', ');
      return `For Silver, use the catechism’s own words: ${swaps}.`;
    }
    if (g.outOfOrder) return 'For Silver, say the key words in the order the answer gives them.';
    // A key word was only nearly said ("turned" for "turn", or "our" left out
    // of "our God"), so quote it rather than blame the order.
    const keyWords = new Set(ownWords.flatMap((phrase) => phrase.toLowerCase().split(/\s+/)));
    const onKeyWords = corrections.filter((c) => c.answerWords.some((w) => keyWords.has(w)));
    return spokenCorrections(onKeyWords.length ? onKeyWords : corrections);
  }

  if (g.answerAsFeedback) return `The answer is: ${answer}`;

  const negation = g.negated
    ? 'You added a “not” or “never” that isn’t in the answer, which turns its meaning round.'
    : '';
  if (!g.missingIdeas.length) return negation;

  const most =
    g.ideasCovered > g.ideasTotal / 2 || (g.missingIdeas.length === 1 && g.ideasCovered > 0);
  // Where a key word was swapped for another, say which: "life" for "grace".
  const keyWords = new Set(
    g.missingWords
      .flatMap((phrase) => phrase.toLowerCase().split(/\s+/))
      .filter((word) => !SKIPPED_IN_BRONZE.has(word))
  );
  const swapped = corrections
    .filter((c) => c.swapped && c.answerWords.some((w) => keyWords.has(w)))
    .slice(0, MAX_SPOKEN_CORRECTIONS)
    .map((c) => c.sentence);

  return [
    most && !g.negated ? 'You’ve got most of it.' : '',
    g.missingIdeas.length === 1
      ? `Only one key idea was missing: the concept of ${g.missingIdeas[0]}.`
      : missingConcepts(g.missingIdeas),
    ...swapped,
    negation,
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * The grade as spoken, at every feedback level: its name alone, so any feedback
 * follows straight on. Only Gold adds what it means.
 */
export function briefVerdict(grade: Grade): string {
  if (grade.level === 'gold') return 'Gold. Word perfect.';
  if (grade.level === 'silver') return 'Silver.';
  if (grade.level === 'bronze') return 'Bronze.';
  return 'No grade yet.';
}
