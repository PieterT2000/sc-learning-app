import { MAX_REPORTS, MAX_TRANSCRIPT, pendingSend, sendReports, parseReports, reportEmail, reportKey, toggleReport, setExpected, removeReports, loadReports, isFlagged, type GradeReport } from './gradeReport';
import seed from './seed.json';
import larger from './seed-larger.json';

let failures = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}`);
  if (!ok) {
    failures++;
    if (detail !== undefined) console.log('       ', JSON.stringify(detail));
  }
}

// A stand-in for the browser's storage.
const store = new Map<string, string>();
(globalThis as unknown as { window: unknown }).window = {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
};

const one: GradeReport = { at: '2026-12-22T10:00:00.000Z', questionId: 1, transcript: "man's main purpose", level: 'bronze', typed: false };

console.log('what the route accepts');
check('a good report', parseReports([one])?.length === 1);
check('with the grade expected', parseReports([{ ...one, expected: 'silver' }])?.[0].expected === 'silver');
check('nothing', parseReports([]) === null && parseReports(undefined) === null && parseReports('x') === null);
check('too many', parseReports(Array(MAX_REPORTS + 1).fill(one)) === null);
check('no such question', parseReports([{ ...one, questionId: 108 }]) === null);
check('too long', parseReports([{ ...one, transcript: 'a'.repeat(MAX_TRANSCRIPT + 1) }]) === null);
check('a made-up grade', parseReports([{ ...one, level: 'platinum' }]) === null && parseReports([{ ...one, expected: 'toString' }]) === null);
check('one bad one spoils the lot', parseReports([one, {}]) === null);
check('extra fields are dropped', !('name' in (parseReports([{ ...one, name: 'x' }])![0] as object)));

console.log('the email');
{
  const q = seed[0];
  const mail = reportEmail([{ ...one, transcript: q.answer, expected: 'gold' }], 'abc1234');
  check('names the question', mail.subject === 'Grade report: question 1', mail.subject);
  check('has the version, question and answer', ['abc1234', q.question, q.answer].every((s) => mail.text.includes(s)), mail.text);
  check('grades it again', mail.text.includes('This version grades it: Gold'), mail.text);
  check('gives both grades', mail.text.includes('Grade given: Bronze') && mail.text.includes('Grade expected: Gold'), mail.text);
  check('counts several', reportEmail([one, { ...one, questionId: 2 }], 'v').subject === 'Grade report: 2 answers');
}

console.log('the Larger Catechism');
{
  const q = larger[98];
  const report: GradeReport = { ...one, catechism: 'larger', questionId: 99, transcript: q.answer };
  check('a report of a long answer is accepted whole', parseReports([report])?.[0].transcript === q.answer && parseReports([{ ...report, questionId: 196 }])?.[0].catechism === 'larger');
  check('a made-up catechism is not', parseReports([{ ...report, catechism: 'other' }]) === null && parseReports([{ ...report, questionId: 197 }]) === null);
  const mail = reportEmail([report], 'v');
  check('the email names it and grades it as the Larger', mail.subject === 'Grade report: Larger Catechism question 99' && mail.text.includes(q.question) && mail.text.includes('This version grades it: Gold'), mail);
  check('the same question in each catechism is flagged apart', reportKey({ ...one, catechism: 'larger' }) !== reportKey(one) && reportKey({ ...one, catechism: 'shorter' }) === reportKey(one));
}

console.log('waiting on the device');
{
  check('flagging keeps it', toggleReport(one).length === 1 && isFlagged(one));
  check('flagging again takes it off', toggleReport(one).length === 0 && !isFlagged(one));
  toggleReport(one);
  check('the grade expected is kept', setExpected(reportKey(one), 'silver')[0].expected === 'silver');
  const long = { ...one, questionId: 2, transcript: 'a'.repeat(MAX_TRANSCRIPT + 50) };
  toggleReport(long);
  check('a long answer is cut, and still counts as flagged', loadReports().length === 2 && isFlagged(long));
  check('sent ones are removed', removeReports([one]).length === 1);
  for (let i = 0; i < MAX_REPORTS + 5; i++) toggleReport({ ...one, transcript: `try ${i}` });
  check('the oldest make room', loadReports().length === MAX_REPORTS && !isFlagged({ ...one, transcript: 'try 0' }));
  store.set('catechism-voice-grade-reports-v1', '{nonsense');
  check('unreadable storage is empty', loadReports().length === 0);
}

async function sending() {
  console.log('sending');
  store.clear();
  let calls = 0;
  let answer: (res: { ok: boolean }) => void = () => {};
  (globalThis as unknown as { fetch: unknown }).fetch = () => {
    calls++;
    return new Promise((resolve) => (answer = resolve));
  };
  toggleReport(one);
  const first = sendReports(loadReports());
  const second = sendReports(loadReports());
  check('asking again while it is on its way sends once', calls === 1 && first === second && pendingSend() === first, calls);
  answer({ ok: true });
  check('both hear that it went', (await first) && (await second));
  check('and the sent one is no longer waiting', loadReports().length === 0 && pendingSend() === null);
  toggleReport(one);
  const failed = sendReports(loadReports());
  answer({ ok: false });
  check('a refused one is kept', !(await failed) && loadReports().length === 1 && calls === 2);
}

void sending().then(() => {
  if (failures) {
    console.log(`${failures} grade report check(s) FAILED`);
    process.exit(1);
  }
  console.log('all grade report checks passed');
});
