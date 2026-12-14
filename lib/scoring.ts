/**
 * Grades a spoken or typed answer. There's no difficulty to choose up front:
 * every answer is marked with the highest level it reaches.
 *
 *   hard   - every word, exactly, in order
 *   medium - every key word, in the answer's order
 *   easy   - every key word, in any order
 *   none   - key words missing
 *
 * "Key words" are everything not listed in FUNCTION_WORDS (scoringConfig.ts).
 */
import { wordLevelDiff } from './wordDiff';
import { FUNCTION_WORDS, NORMALISE_RULES, MAX_LISTED_MISSING } from './scoringConfig';

export type Level = 'none' | 'easy' | 'medium' | 'hard';

export const LEVEL_RANK: Record<Level, number> = { none: 0, easy: 1, medium: 2, hard: 3 };

export const LEVEL_LABELS: Record<Level, string> = {
  none: 'Not yet',
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

export const LEVEL_BLURBS: Record<Level, string> = {
  none: 'Key words missing',
  easy: 'Every key word, any order',
  medium: 'Every key word, in order',
  hard: 'Every word exactly',
};

export type WordOp = -1 | 0 | 1; // -1 missing, 0 correct, 1 extra

export interface Grade {
  level: Level;
  /** Reference key words not spoken at all (display form, de-duplicated). */
  missingKeyWords: string[];
  /** Content words the speaker added that aren't in the answer. */
  extraKeyWords: string[];
  keyWordsTotal: number;
  keyWordsMatched: number;
  /** Word-level green/red diff against the answer. */
  diffs: Array<{ op: WordOp; word: string }>;
  /** What kept it from word-perfect, e.g. 'missing "is"; added "the"'. Empty at Hard. */
  wordChanges: string;
  /**
   * Human-readable explanation. `gradeAnswer` fills this with a deterministic
   * template; the hybrid feedback layer (lib/feedbackClient.ts) may replace it
   * with an LLM-phrased version built from the same facts.
   */
  feedback: string;
}

// --- helpers ----------------------------------------------------------------

/** Phrase-level rewrites that absorb harmless Groq Whisper spelling choices. */
export function normalise(text: string): string {
  let out = text ?? '';
  for (const { pattern, replace } of NORMALISE_RULES) out = out.replace(pattern, replace);
  return out.replace(/\s+/g, ' ').trim();
}

function tokens(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

/** Lowercased, punctuation-stripped form used for matching. */
function matchKey(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Trim edge punctuation for display but keep internal apostrophes/hyphens. */
function displayWord(raw: string): string {
  return raw.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
}

interface KeyWord {
  key: string;
  display: string;
}

/** Tokens that aren't in FUNCTION_WORDS, in order. */
function contentWords(text: string): KeyWord[] {
  const out: KeyWord[] = [];
  for (const t of tokens(text)) {
    const key = matchKey(t);
    if (!key || FUNCTION_WORDS.has(key)) continue;
    out.push({ key, display: displayWord(t) });
  }
  return out;
}

function dedupeByKey(words: KeyWord[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const w of words) {
    if (seen.has(w.key)) continue;
    seen.add(w.key);
    out.push(w.display);
  }
  return out;
}

function quoteList(words: string[]): string {
  return words.map((w) => `"${w}"`).join(', ');
}

/** 'missing "a", "b"' up to the cap, then 'missing 9 words (from "a" on)'. */
function listOrCount(verb: string, words: string[]): string {
  if (words.length <= MAX_LISTED_MISSING) return `${verb} ${quoteList(words)}`;
  return `${verb} ${words.length} words (from ${quoteList([words[0]])} on)`;
}

/** Whether every one of refKeys turns up in hypKeys in the same order. */
function inOrder(refKeys: string[], hypKeys: string[]): boolean {
  let i = 0;
  for (const h of hypKeys) {
    if (i < refKeys.length && h === refKeys[i]) i++;
  }
  return i === refKeys.length;
}

// --- grading ----------------------------------------------------------------

export function gradeAnswer(reference: string, hypothesis: string): Grade {
  const ref = normalise(reference);
  const hyp = normalise(hypothesis);

  const refWords = contentWords(ref);
  const hypWords = contentWords(hyp);
  const refSet = new Set(refWords.map((w) => w.key));
  const hypSet = new Set(hypWords.map((w) => w.key));

  const missingKeyWords = dedupeByKey(refWords.filter((w) => !hypSet.has(w.key)));
  const extraKeyWords = dedupeByKey(hypWords.filter((w) => !refSet.has(w.key)));
  const keyWordsTotal = refSet.size;
  const keyWordsMatched = keyWordsTotal - missingKeyWords.length;

  const { diffs } = wordLevelDiff(ref, hyp);
  const missing = diffs.filter((d) => d.op === -1).map((d) => displayWord(d.word));
  const added = diffs.filter((d) => d.op === 1).map((d) => displayWord(d.word));
  const exact = diffs.length > 0 && missing.length === 0 && added.length === 0;

  let level: Level = 'none';
  if (exact) level = 'hard';
  else if (missingKeyWords.length === 0) {
    level = inOrder(
      refWords.map((w) => w.key),
      hypWords.map((w) => w.key)
    )
      ? 'medium'
      : 'easy';
  }

  const wordChanges = [
    missing.length ? listOrCount('missing', missing) : '',
    added.length ? listOrCount('added', added) : '',
  ]
    .filter(Boolean)
    .join('; ');

  return {
    level,
    missingKeyWords,
    extraKeyWords,
    keyWordsTotal,
    keyWordsMatched,
    diffs,
    wordChanges,
    feedback: templateFeedback({
      level,
      missingKeyWords,
      extraKeyWords,
      keyWordsTotal,
      keyWordsMatched,
      wordChanges,
    }),
  };
}

/**
 * Deterministic fallback wording. Always factually consistent with the level
 * above; the LLM layer only makes it read more naturally.
 */
function templateFeedback(g: Omit<Grade, 'diffs' | 'feedback'>): string {
  if (g.level === 'hard') {
    return 'That was word perfect — every word exactly as the catechism has it.';
  }
  if (g.level === 'medium') {
    return `You had every key idea, in the answer’s order. To be word perfect: ${g.wordChanges}.`;
  }

  const parts: string[] = [];
  const bigMiss = g.missingKeyWords.length > MAX_LISTED_MISSING;

  if (g.level === 'easy') {
    parts.push('You had every key idea, but not in the order the answer gives them.');
  } else if (bigMiss) {
    parts.push(
      `Large parts of the answer were missing — you had ${g.keyWordsMatched} of the ${g.keyWordsTotal} key ideas. Go back and relearn the whole answer rather than patching in single words.`
    );
  } else {
    const carry = g.missingKeyWords.length === 1 ? 'that word carries' : 'those words carry';
    parts.push(
      `You didn’t say ${quoteList(g.missingKeyWords)} — ${carry} part of what the answer means.`
    );
  }

  if (g.extraKeyWords.length && !bigMiss) {
    parts.push(`You added ${quoteList(g.extraKeyWords)}, which isn’t in the answer.`);
  }

  return parts.join(' ');
}

function coverageWord(ratio: number): string {
  if (ratio >= 0.9) return 'just a word or two off';
  if (ratio >= 0.6) return 'you had most of it';
  if (ratio >= 0.3) return 'you had some of it';
  return 'most of the answer was missing';
}

/**
 * The one-line spoken summary for the "Brief" and "Say answer" feedback
 * levels. No quoted word lists, no "how to fix it" - just where you stand.
 */
export function briefVerdict(grade: Grade): string {
  if (grade.level === 'hard') return 'Word perfect. That’s Hard.';
  if (grade.level === 'medium') return 'Medium — all the key ideas, in order.';
  if (grade.level === 'easy') return 'Easy — all the key ideas, but out of order.';
  const ratio = grade.keyWordsTotal ? grade.keyWordsMatched / grade.keyWordsTotal : 0;
  return `Not yet — ${coverageWord(ratio)}.`;
}
