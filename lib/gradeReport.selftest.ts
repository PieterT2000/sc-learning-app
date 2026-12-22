import { MAX_REPORTS, MAX_TRANSCRIPT, parseReports, reportEmail, reportKey, toggleReport, setExpected, removeReports, loadReports, isFlagged, type GradeReport } from './gradeReport';
import seed from './seed.json';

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

if (failures) {
  console.log(`${failures} grade report check(s) FAILED`);
  process.exit(1);
}
console.log('all grade report checks passed');
