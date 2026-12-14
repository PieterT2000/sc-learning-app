/**
 * Deterministic checks for the grading logic in scoring.ts. No test framework
 * in the prototype - run it directly:
 *
 *   npm run test:scoring
 *
 * The hybrid LLM feedback layer (app/api/feedback) is deliberately not
 * exercised here; only the local, authoritative judgment is.
 */
import { gradeAnswer, briefVerdict } from './scoring';
import { MAX_LISTED_MISSING } from './scoringConfig';
import { cleanTranscript } from './transcriptCleanup';
import { listenTimings } from './handsFreeConfig';
import seed from './seed.json';

const Q1 = 'Man’s chief end is to glorify God, and to enjoy him for ever.';
const Q4 =
  'God is a Spirit, infinite, eternal, and unchangeable, in his being, wisdom, power, holiness, justice, goodness, and truth.';
const Q6 =
  'There are three persons in the Godhead; the Father, the Son, and the Holy Ghost; and these three are one God, the same in substance, equal in power and glory.';

let failures = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) {
    console.log(`  ok   ${name}`);
  } else {
    failures++;
    console.log(`  FAIL ${name}`);
    if (detail !== undefined) console.log('       ', JSON.stringify(detail));
  }
}

const REVERSED = 'truth goodness justice holiness power wisdom being unchangeable eternal infinite Spirit God';
const IN_ORDER = 'God Spirit infinite eternal unchangeable being wisdom power holiness justice goodness truth';

console.log('hard: every word');
{
  // "for ever" (answer key) vs "forever" (Whisper) must be a full match,
  // as must dropped punctuation and casing.
  const r = gradeAnswer(Q1, 'Mans chief end is to glorify God and to enjoy him forever');
  check('Q1 "forever" == "for ever", punctuation ignored -> hard', r.level === 'hard', r);
}
{
  // digits -> number words, "Holy Spirit" -> "Holy Ghost"
  const spoken =
    'There are 3 persons in the Godhead, the Father, the Son, and the Holy Spirit, and these 3 are one God, the same in substance, equal in power and glory';
  const r = gradeAnswer(Q6, spoken);
  check('Q6 "3"->"three" and "Holy Spirit"->"Holy Ghost" normalised -> hard', r.level === 'hard', r);
}

console.log('medium: key words in order');
{
  const r = gradeAnswer(Q1, 'Man’s chief end is to glorify God and enjoy him for ever');
  check('Q1 one small word dropped -> medium, and it is named', r.level === 'medium' && r.wordChanges.includes('"to"'), r);
}
{
  const r = gradeAnswer(Q4, IN_ORDER);
  check('Q4 key words in order, small words dropped -> medium', r.level === 'medium', r);
  check('many small words missed -> a count, not every word', /missing \d+ words/.test(r.wordChanges), r.wordChanges);
}

console.log('easy: key words in any order');
{
  const r = gradeAnswer(Q4, REVERSED);
  check('Q4 all key words reversed -> easy, nothing missing', r.level === 'easy' && r.missingKeyWords.length === 0, r);
}
{
  const r = gradeAnswer(Q1, 'chief end Man’s glorify God enjoy him forever');
  check('Q1 no small words, start shuffled -> easy', r.level === 'easy', r);
}

console.log('not yet');
{
  const r = gradeAnswer(Q4, 'God is a Spirit, infinite, eternal, in his being, wisdom, power');
  check(
    'Q4 five key words missing -> none, all five listed',
    r.level === 'none' &&
      ['unchangeable', 'holiness', 'justice', 'goodness', 'truth'].every((w) =>
        r.missingKeyWords.map((m) => m.toLowerCase()).includes(w)
      ),
    r
  );
}
{
  const r = gradeAnswer(Q1, '');
  check('nothing said -> none', r.level === 'none', r);
}
{
  const r = gradeAnswer(Q4, 'God is a Spirit');
  const quotedTail = r.feedback.includes('"truth"') || r.feedback.includes('"goodness"');
  check(
    `Q4 mostly missing (${r.missingKeyWords.length} > ${MAX_LISTED_MISSING}) -> feedback summarises, no long quoted list`,
    r.missingKeyWords.length > MAX_LISTED_MISSING && !quotedTail && /key idea/i.test(r.feedback),
    r.feedback
  );
}
{
  const all = seed.filter((q) => gradeAnswer(q.answer, q.answer).level !== 'hard');
  check('every catechism answer, recited exactly, is hard', all.length === 0, all.map((q) => q.id));
}

console.log('brief verdict');
{
  const say = (hyp: string) => briefVerdict(gradeAnswer(Q4, hyp));
  check('names Hard', say(Q4).includes('Hard'), say(Q4));
  check('names Medium', say(IN_ORDER).startsWith('Medium'), say(IN_ORDER));
  check('names Easy', say(REVERSED).startsWith('Easy'), say(REVERSED));
  const miss = say('God is a Spirit');
  check('big miss -> "Not yet" + coverage, no quoted words', /^Not yet/.test(miss) && !miss.includes('"'), miss);
}

console.log('transcript cleanup');
{
  const seg = (...t: string[]) => cleanTranscript({ segments: t.map((text) => ({ text })) });
  const v = seg(' The word of God.', ' Subtitles by the Amara.org community', ' Thank you.');
  check('silence hallucinations after real speech are dropped', v === 'The word of God.', v);
  const s = cleanTranscript({ text: 'Subtitles by the Amara.org community' });
  check('silence only -> empty transcript', s === '', s);
  const lost = seed.filter((q) => q.answer.split(/(?<=[.;:,])\s+/).some((part) => seg(part) === ''));
  check('no part of any catechism answer is ever dropped', lost.length === 0, lost.map((q) => q.id));
}
console.log('listening wait');
{
  check('forever never stops on silence', listenTimings('forever').trailingSilenceMs === null && listenTimings('forever').noSpeechMs === null);
  check('3s wait still allows 10s to start answering', listenTimings('3').trailingSilenceMs === 3000 && listenTimings('3').noSpeechMs === 10000);
  check('30s wait applies before the first word too', listenTimings('30').noSpeechMs === 30000);
}

console.log(failures === 0 ? '\nall scoring checks passed' : `\n${failures} scoring check(s) FAILED`);
process.exit(failures === 0 ? 0 : 1);
