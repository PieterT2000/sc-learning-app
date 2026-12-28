/**
 * Fisher's Catechism, reached from the words of an answer (components/Fisher.tsx).
 *
 *   lib/fishersCatechism.json  Fisher's questions and answers: [number, question, answer], by catechism question.
 *                              Built by scripts/build-fisher.py.
 *   lib/fisherPhrases.json     the phrases of each answer, and the numbers of Fisher's questions that explain
 *                              each one ("1-6, 44-46"). Edited by hand; `reviewed` is set once a person has
 *                              checked it. `npm run test:fisher` checks both files.
 */
import phrasesJson from './fisherPhrases.json';

export type FisherQuestion = [number: number, question: string, answer: string];
export type FisherText = Record<string, FisherQuestion[]>;

const phrases = phrasesJson as unknown as Record<string, { reviewed: boolean; phrases: Record<string, string> }>;

/** Fisher asks nothing of his own about these: each only recites a commandment, or is taken with the next question. */
export const NO_FISHER = [43, 45, 49, 53, 57, 63, 67, 70, 73, 76, 79];
export const hasFisher = (id: number) => !NO_FISHER.includes(id);

export const phrasesOf = (id: number): Record<string, string> => phrases[id]?.phrases ?? {};

/** The numbers in "1-6, 44-46". */
export const numbersIn = (range: string): number[] =>
  range.split(',').flatMap((part) => {
    const [from, to = from] = part.split('-').map(Number);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  });

/** The answer cut into its phrases and the words between them. A phrase is matched where it first appears. */
export function splitAnswer(answer: string, list: string[]): { text: string; phrase: boolean }[] {
  const out: { text: string; phrase: boolean }[] = [];
  let at = 0;
  const found = list.map((p) => ({ p, i: answer.indexOf(p) })).filter((x) => x.i >= 0);
  for (const { p, i } of found.sort((a, b) => a.i - b.i)) {
    if (i < at) continue; // overlaps the one before
    if (i > at) out.push({ text: answer.slice(at, i), phrase: false });
    out.push({ text: p, phrase: true });
    at = i + p.length;
  }
  if (at < answer.length) out.push({ text: answer.slice(at), phrase: false });
  return out;
}
