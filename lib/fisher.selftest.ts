/**
 * Checks Fisher's text and the phrases it is reached from (fisher.ts). Run with:
 *
 *   npm run test:fisher
 */
import { hasFisher, numbersIn, phrasesOf, splitAnswer, type FisherText } from './fisher';
import fisherJson from './fishersCatechism.json';
import phrasesJson from './fisherPhrases.json';
import seed from './seed.json';

const text = fisherJson as unknown as FisherText;
let failures = 0;
function check(name: string, bad: unknown[]) {
  if (bad.length) failures++;
  console.log(bad.length ? `  FAIL ${name}: ${JSON.stringify(bad)}` : `  ok   ${name}`);
}

check('ranges are read', JSON.stringify(numbersIn('1-3, 7')) === '[1,2,3,7]' ? [] : [numbersIn('1-3, 7')]);

check('every other question has his text', seed.filter((q) => !!text[q.id] !== hasFisher(q.id)).map((q) => q.id));
const all = Object.entries(text).flatMap(([id, qs]) => qs.map((q) => ({ id, q })));
check('his questions are numbered in order', all.filter(({ id, q }) => text[id][q[0] - 1] !== q).map(({ id, q }) => `${id}.${q[0]}`));
check(
  'no page headings or merged questions are left in it',
  all.filter(({ q }) => /FISHER.S CATECHISM|QUESTION \d|ANSWER:|\bQ\. ?\d/.test(q[1] + q[2]) || q[1].length < 8 || q[2].length < 3).map(({ id, q }) => `${id}.${q[0]}`)
);

const badPhrases: string[] = [];
const badNumbers: string[] = [];
for (const id of Object.keys(phrasesJson).map(Number)) {
  const answer = seed.find((q) => q.id === id)!.answer;
  const list = Object.entries(phrasesOf(id));
  const shown = splitAnswer(answer, list.map(([p]) => p));
  if (shown.map((s) => s.text).join('') !== answer) badPhrases.push(`${id}: answer changed`);
  for (const [p, range] of list) {
    if (!shown.some((s) => s.phrase && s.text === p)) badPhrases.push(`${id}: ${p}`);
    const ns = numbersIn(range);
    if (!ns.length || ns.some((n) => !text[id]?.[n - 1])) badNumbers.push(`${id}: ${p}: ${range}`);
  }
}
check('every phrase is word for word in its answer, and none overlap', badPhrases);
check('every number is one of his questions', badNumbers);

if (failures) {
  console.log(`\n${failures} failed`);
  process.exit(1);
}
console.log('\nAll passed');
