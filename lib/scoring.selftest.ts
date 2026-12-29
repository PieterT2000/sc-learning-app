/**
 * Deterministic checks for the grading logic (scoring.ts) and the grading
 * dictionary. No test framework - run it directly:
 *
 *   npm run test:scoring
 */
import { gradeAnswer, briefVerdict, hardWordsFor, inOrder, LEVEL_RANK } from './scoring';
import { cleanTranscript } from './transcriptCleanup';
import { listenTimings } from './handsFreeConfig';
import { replaceWord, suggestionsFor } from './mishearings';
import { pauseAroundQuotes, commasAroundQuotes } from './speechPauses';
import dictionary from './gradingDictionary.json';
import seed from './seed.json';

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

const grade = (id: number, said: string) => gradeAnswer({ id }, said);
const is = (name: string, id: number, said: string, level: string) => {
  const g = grade(id, said);
  check(name, g.level === level, { level: g.level, missing: g.missingWords, negated: g.negated });
};

console.log('gold: every word');
is('Q1 "forever", punctuation and apostrophes ignored', 1, 'Mans chief end is to glorify God and to enjoy him forever', 'gold');
is('Q6 digits for numbers', 6, 'There are 3 persons in the Godhead, the Father, the Son, and the Holy Ghost, and these 3 are one God, the same in substance, equal in power and glory', 'gold');
is('American spelling and joined words', 63, 'The fifth commandment is, Honor thy father and thy mother: that thy days may be long upon the land which the Lord thy God giveth thee', 'gold');
is('"um" and a stutter are ignored', 1, "Um, man's chief end is is to glorify God, and to, er, enjoy him for ever", 'gold');
is('a one-letter slip in a hard word is forgiven', 33, "Justification is an act of God's free grace, wherein he pardoneth all our sins, and accepteth us as righteous in his sight, only for the righteousness of Christ inputed to us, and received by faith alone", 'gold');
{
  const q18 = (said: string) => `The sinfulness of that estate ${said} man fell, consists in the guilt of Adam's first sin, the want of original righteousness, and the corruption of his whole nature, which is commonly called original sin; together with all actual transgressions which proceed from it`;
  for (const heard of ['wearing to', 'where into', 'wherein to', "we're into", "we’re on to", 'wear onto', 'were into', 'Where-into']) {
    is(`Q18 "whereinto" heard as "${heard}" is still Gold`, 18, q18(heard), 'gold');
  }
  is('Q18 a different word there is not forgiven', 18, q18('wherein'), 'silver');
}
is('Q17 "an estate" heard as "a state"', 17, 'The fall brought mankind into a state of sin and misery', 'gold');
is('Q13 "the estate" heard as "the state"', 13, 'Our first parents, being left to the freedom of their own will, fell from the state wherein they were created, by sinning against God', 'gold');
is('Q20 "an estate" heard as "a state" (twice in the answer)', 20, 'God having, out of his mere good pleasure, from all eternity, elected some to everlasting life, did enter into a covenant of grace, to deliver them out of the state of sin and misery, and to bring them into a state of salvation by a Redeemer', 'gold');
is('Q17 "fall" heard as "fool"', 17, 'The fool brought mankind into an estate of sin and misery', 'gold');
is('Q17 "fall" heard as "full"', 17, 'The full brought mankind into an estate of sin and misery', 'gold');
is('Q19 "fall" heard as "full"', 19, 'All mankind, by their full, lost communion with God, are under his wrath and curse, and so made liable to all miseries in this life, to death itself, and to the pains of hell for ever', 'gold');
is('Q95 "baptised" is the same word as "baptized"', 95, 'Baptism is not to be administered to any that are out of the visible Church, till they profess their faith in Christ, and obedience to him; but the infants of such as are members of the visible Church are to be baptised', 'gold');
is('Q92 "an holy ordinance", as some printed editions have it, is Gold', 92, 'A Sacrament is an holy ordinance instituted by Christ; wherein, by sensible signs, Christ and the benefits of the new covenant are represented, sealed, and applied to believers', 'gold');
check('words speech-to-text mishears are hinted to it', hardWordsFor(18).includes('whereinto') && hardWordsFor(17).includes('fall') && hardWordsFor(95).includes('baptized'), [hardWordsFor(18), hardWordsFor(17), hardWordsFor(95)]);
check(
  'every catechism answer, recited exactly, is Gold',
  seed.every((q) => grade(q.id, q.answer).level === 'gold'),
  seed.filter((q) => grade(q.id, q.answer).level !== 'gold').map((q) => q.id)
);

console.log('not word perfect: old forms and modern names');
is('"has" for "hath" is Silver, not Gold', 7, 'The decrees of God are his eternal purpose according to the counsel of his will whereby for his own glory he has foreordained whatsoever comes to pass', 'silver');
is('"Holy Spirit" for "Holy Ghost" is Silver, not Gold', 6, 'There are three persons in the Godhead, the Father, the Son, and the Holy Spirit, and these three are one God, the same in substance, equal in power and glory', 'silver');
is('"you shall" for "thou shalt" is Silver', 73, 'The eighth commandment is, you shall not steal', 'silver');
check('old words in the answer are hinted to speech-to-text', hardWordsFor(7).includes('hath') && hardWordsFor(6).includes('holy ghost'), [hardWordsFor(7), hardWordsFor(6)]);

console.log('silver: the catechism’s own words, in order');
is('Q2 with "the Word of God"', 2, 'The Word of God is our rule', 'silver');
is('Q1 without restating the question', 1, 'To glorify God and enjoy him for ever', 'silver');
is('Q45 just the commandment', 45, 'Thou shalt have no other gods before me', 'silver');

console.log('bronze: every idea, any order or accepted words');
is('Q2 "the Bible" for "the Word of God"', 2, 'The Bible is our rule', 'bronze');
is('Q3 own words, out of order', 3, 'What duty God requires of man, and what man is to believe concerning God', 'bronze');
is('Q1 substitutes and word endings', 1, 'Praising God and delighting in him always', 'bronze');
is('Q14 "not obeying" is an accepted phrase, not a reversal', 14, "Sin is not obeying, or breaking, God's law", 'bronze');
{
  const g = grade(2, 'The Bible is our rule');
  check('the substitute is reported', g.swaps.some((s) => s.expected === 'Word of God' && s.said === 'Bible'), g.swaps);
}
// The wrong form of a word still gets its idea across, so no idea is reported missing.
for (const [id, word, said] of [
  [43, 'brought', 'bringing'],
  [57, 'made', 'making'],
  [73, 'steal', 'stolen'],
  [96, 'showed', 'showing'],
  [32, 'justification', 'justified'],
] as const) {
  const answer = seed[id - 1].answer;
  const g = grade(id, answer.replace(word, said));
  check(
    `Q${id} "${said}" for "${word}" is Bronze with no idea missing`,
    answer.includes(word) && g.level === 'bronze' && g.missingIdeas.length === 0,
    [g.level, g.feedback]
  );
}

console.log('no grade');
is('Q4 missing two attributes', 4, 'God is a Spirit, infinite, and unchangeable, in his being, wisdom, power, holiness, justice, and goodness', 'none');
is('Q5 missing its only idea', 5, 'There is but one', 'none');
console.log('bronze: one key idea may be missing');
is('Q3 missing one idea (our duty)', 3, 'The Scriptures teach what man is to believe concerning God', 'bronze');
is('Q4 missing one attribute', 4, 'God is a Spirit, infinite, eternal, and unchangeable, in his being, wisdom, power, holiness, justice, and goodness', 'bronze');
is('an added "not" turns the meaning round', 1, 'Man’s chief end is not to glorify God and enjoy him for ever', 'none');
is('nothing said', 1, '', 'none');
{
  const g = grade(4, 'God is a Spirit');
  check('a big miss is answered with the answer', g.answerAsFeedback && g.feedback === `The answer is: ${seed[3].answer}`, g.feedback);
}

console.log('word chips');
{
  // Missed words as -word, extra words as +word.
  const chips = (id: number, said: string) =>
    grade(id, said).diffs.map((d) => (d.op === -1 ? '-' : d.op === 1 ? '+' : '') + d.word).join(' ');
  const q4 = chips(4, 'God is a Spirit, infinite, eternal, and unchangeable, in his being, wisdom, power, holiness, justice, and goodness');
  check('a meaningful word is matched before a small one', q4.endsWith('justice, +and goodness, -and -truth.'), q4);
  const q13 = chips(13, seed[12].answer.replace('freedom of', 'of freedom'));
  check('a small word moved is shown as moved, not the meaningful one', q13.includes('the +of freedom -of their'), q13);
  const q3 = chips(3, 'The Scriptures principally teach what duty God requires of man, and what man is to believe concerning God.');
  check('matched words are kept in unbroken runs', q3.includes('+and +what man is to believe concerning God,'), q3);
}

console.log('feedback');
{
  const q92 = (order: string, covenant: string) => `A Sacrament is a holy ordinance ${order} by Christ; wherein, by sensible signs, Christ and the benefits of the ${covenant} are represented, sealed, and applied to believers`;
  const swapped = grade(92, q92('instituted', 'covenant of life')).feedback;
  check('a swapped key word is told in its phrase, with the idea', swapped.includes('Only one key idea was missing: the concept of Christ and the benefits of the new covenant.') && swapped.includes('“Christ and the benefits of the covenant of life are represented” instead of “Christ and the benefits of the new covenant are represented”'), swapped);
  const q20 = grade(20, seed[19].answer.replace('covenant of grace', 'covenant of life')).feedback;
  check('"covenant of life" instead of "covenant of grace"', q20 === 'You’ve got most of it. Only one key idea was missing: the concept of a covenant of grace. You said “did enter into a covenant of life” instead of “did enter into a covenant of grace”.', q20);
  const two = grade(4, 'God is a Spirit, infinite, and unchangeable, in his being, wisdom and power').feedback;
  check('several ideas are named together', two === 'You’ve got most of it. The concepts of God being eternal and of his holiness, justice, goodness and truth were missing.', two);
  check('under half met gets no "most of it"', !grade(4, 'God is a Spirit, infinite and eternal').feedback.includes('most of it'));
  check('nothing said on a one-idea question gives the answer', grade(5, '').answerAsFeedback);
  // Q57 has 8 ideas and 80% of 8 rounds to 6; Q1 has 3 and rounds to 2.
  check('two of three ideas missing gives the answer', grade(1, 'glorify God').answerAsFeedback);
  check('one of three missing does not', !grade(1, 'glorify God and enjoy him').answerAsFeedback);
  const silver = grade(7, 'The decrees of God are his eternal purpose according to the counsel of the will whereby for his own glory he hath foreordained whatsoever comes to pass');
  check('a small word is corrected in context', silver.level === 'silver' && silver.wordChanges === 'You said “according to the counsel of the will” instead of “according to the counsel of his will”.', silver.wordChanges);
  const left = grade(2, seed[1].answer.replace('which is contained', 'which contained')).wordChanges;
  check('a left-out word is told with both neighbours', left === 'You left out “is” in “which is contained in the Scriptures of the Old and New Testaments”.', left);
  const messy = grade(4, seed[3].answer.replace('Spirit', 'ghost').replace('eternal', 'everlasting').replace('being', 'nature').replace('power', 'strength').replace('justice', 'fairness')).wordChanges;
  check('many corrections are cut to three', (messy.match(/“[^”]*”\./g) ?? []).length === 3 && messy.endsWith('Plus a few other small words.'), messy);
  const q9 = seed[8].answer;
  const comma = grade(9, q9.replace(', by the word', ' of the word')).wordChanges;
  check('a quote stops at a comma and takes in the rest of the clause', comma === 'You said “of the word of his power” instead of “by the word of his power”.', comma);
  const dropped = grade(9, q9.replace(', and all very good', '')).wordChanges;
  check('a whole clause left out is quoted on its own', dropped === 'You left out “and all very good”.', dropped);
  const tail = grade(9, q9.replace('very good', 'very good indeed')).wordChanges;
  check('a word added at the very end says what it followed', tail === 'You added “indeed” in “and all very good indeed”.', tail);
  // Transcripts from testing on a phone.
  const q87 = 'Repentance unto knife is a saving grace, whereby a sinner, out of a true sense of his sin, and apprehension of the mercy of God in Christ, Death with grief and hatred off his sin, turned from it unto God, with full purpose of, and endeavor after, new obedience.';
  is('Q87 "knife", "Death", "off" and "turned" are mishearings', 87, q87, 'gold');
  is('Q87 "Darth" for "doth"', 87, seed[86].answer.replace('doth', 'Darth'), 'gold');
  is('Q88 "output" and "communicated"', 88, seed[87].answer.replace('outward', 'output').replace('communicateth', 'communicated'), 'gold');
  is('Q85 "Roth" for "wrath"', 85, seed[84].answer.replace('wrath', 'Roth'), 'gold');
  is('Q46 "require with" for "requireth"', 46, seed[45].answer.replace('requireth', 'require with'), 'gold');
  is('Q47 "for biddeith for" for "forbiddeth the"', 47, seed[46].answer.replace('forbiddeth the', 'for biddeith for'), 'gold');
  is('Q19 a real "death" is left alone', 19, seed[18].answer, 'gold');
  is('Q37 "perfectly holy" is Bronze', 37, seed[36].answer.replace('perfect in holiness', 'perfectly holy'), 'bronze');
  check('small words are not hinted to speech-to-text', !hardWordsFor(87).includes('of'), hardWordsFor(87));
  const reworded = grade(47, seed[46].answer.replace('the true God as God, and our God', 'God as the only true God'));
  check('rewording a phrase with no key word in it is still Silver', reworded.level === 'silver', [reworded.level, reworded.feedback]);
  const nearly = grade(47, seed[46].answer.replace('not worshipping and glorifying', 'not praising and glorifying'));
  check('a missing key word is quoted, not blamed on the order', nearly.level === 'bronze' && !nearly.feedback.includes('order') && nearly.feedback.startsWith('You '), [nearly.level, nearly.feedback]);
  const swappedRound = grade(3, 'What duty God requires of man, and what man is to believe concerning God').feedback;
  check('words said out of order are still told so', swappedRound.includes('order'), swappedRound);
  const moved = grade(47, seed[46].answer.replace('the true God as God, and our God', 'God as the only true God')).wordChanges;
  check('neighbouring short phrases are quoted whole, together', moved === 'You said “God as the only true God” instead of “the true God as God and our God”.', moved);
  const long = grade(46, seed[45].answer.replace('to be the only', 'as the only')).wordChanges;
  check('a phrase over twelve words keeps the short quote', long === 'You said “God as the only” instead of “God to be the only”.', long);
  check('no feedback uses the removed phrases', seed.every((q) => !/relearn|almost the entire|none of the key/i.test(grade(q.id, '').feedback)));
  check('every idea name fits "the concept of"', dictionary.questions.every((q) => q.ideas.every((i) => !/^(We|He|And|So|Or|His|Their|In|Do|To|By|With) /.test(i.idea))), dictionary.questions.flatMap((q) => q.ideas.map((i) => i.idea)).filter((n) => /^(We|He|And|So|Or|His|Their|In|Do|To|By|With) /.test(n)));
}

console.log('pauses around quotes');
{
  const line = 'You said “of the word” instead of “by the word”. Plus more.';
  const timed = pauseAroundQuotes(line, '|');
  check('a pause goes either side of what was said and what the answer says', timed === 'You said |“of the word”| instead of |“by the word”.| Plus more.', timed);
  check('the browser voice gets commas around a quote', commasAroundQuotes(line) === 'You said, “of the word”, instead of, “by the word”. Plus more.', commasAroundQuotes(line));
}

console.log('grading dictionary');
{
  const entries = dictionary.questions;
  check('one entry per question, matching seed.json', entries.length === seed.length && entries.every((e, i) => e.id === seed[i].id && e.question === seed[i].question && e.answer === seed[i].answer));

  const ownWords = (e: (typeof entries)[number]) => e.ideas.flatMap((i) => i.words.map((w) => w[0]));
  const bad = entries.filter((e) => !inOrder(ownWords(e), e.answer));
  check('the catechism wording in each entry is in its answer, in order', bad.length === 0, bad.map((e) => e.id));

  const unreachable: string[] = [];
  const free: string[] = [];
  for (const e of entries) {
    const own = ownWords(e);
    // Every accepted substitute must actually earn at least Bronze in place.
    let at = 0;
    for (const idea of e.ideas) {
      for (const [word, ...others] of idea.words) {
        for (const other of others) {
          const said = own.map((w, i) => (i === at ? other : w)).join(', ');
          if (LEVEL_RANK[grade(e.id, said).level] < LEVEL_RANK.bronze) unreachable.push(`Q${e.id} "${other}" for "${word}"`);
        }
        at++;
      }
    }
    // Leaving one idea out drops to Bronze; leaving two out loses the grade.
    const without = (...skip: number[]) => e.ideas.filter((_, i) => !skip.includes(i)).flatMap((i) => i.words.map((w) => w[0])).join(', ');
    if (e.ideas.length > 1) {
      e.ideas.forEach((_, skip) => {
        if (grade(e.id, without(skip)).level !== 'bronze') free.push(`Q${e.id} without "${e.ideas[skip].idea}"`);
      });
      if (grade(e.id, without(0, 1)).level !== 'none') free.push(`Q${e.id} without its first two ideas`);
    }
  }
  check('every substitute in the dictionary is accepted', unreachable.length === 0, unreachable);
  check('one idea left out is Bronze, two is no grade', free.length === 0, free);
  check('hard words are picked out per question', hardWordsFor(33).includes('imputed') && !hardWordsFor(1).includes('imputed'));
}

console.log('brief verdict');
{
  const said = ['', 'Praising God and delighting in him always', 'To glorify God and enjoy him for ever', seed[0].answer].map((t) => briefVerdict(grade(1, t)));
  check('only Gold says more than the grade’s name', said.join(' | ') === 'No grade yet. | Bronze. | Silver. | Gold. Word perfect.', said);
  const silver = grade(1, 'To glorify God and enjoy him for ever').feedback;
  check('Silver feedback goes straight to the corrections', silver.startsWith('You '), silver);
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
  check('1.5s wait still allows 10s to start answering', listenTimings('1.5').trailingSilenceMs === 1500 && listenTimings('1.5').noSpeechMs === 10000);
  check('30s wait applies before the first word too', listenTimings('30').noSpeechMs === 30000);
}

console.log('misheard words (grading and edit screen suggestions)');
{
  const bad = dictionary.misheard.filter(
    (l) => l.length < 2 || l.some((w) => w !== w.toLowerCase()) || l.slice(1).includes(l[0])
  );
  check('every list is a right word plus lower-case heard words', bad.length === 0, bad);
  const q9 = (seed as Array<{ id: number; answer: string }>).find((q) => q.id === 9)!.answer;
  const q1 = (seed as Array<{ id: number; answer: string }>).find((q) => q.id === 1)!.answer;
  check('"sick" suggests "six" where the answer has "six"', suggestionsFor('sick,', q9).join() === 'six');
  check('...and nothing where it does not', suggestionsFor('sick', q1).length === 0);
  check('a word the answer has is never flagged', suggestionsFor('six', q9).length === 0);
  check('a fix keeps punctuation and a capital', replaceWord('Sick,', 'six') === 'Six,');
  check('grading forgives "sick" for "six"', grade(9, q9.replace('six', 'sick')).level === 'gold');
  const ans = (id: number) => (seed as Array<{ id: number; answer: string }>).find((q) => q.id === id)!.answer;
  check('grading forgives "there" for "their"', grade(11, ans(11).replace(/\btheir\b/, 'there')).level === 'gold');
  check('grading forgives "eight" for "eat"', grade(12, ans(12).replace(/\beat\b/, 'eight')).level === 'gold');
  check('no "their" suggestion where the answer has "there"', suggestionsFor('there', ans(5)).length === 0);
  check('phrase entries ("a state") give no edit-screen suggestion', suggestionsFor('state', ans(19)).length === 0);
}

console.log('old words written as others that sound the same');
{
  const answers = seed as Array<{ id: number; answer: string }>;
  const swap = (id: number, word: string, heard: string) => {
    const { answer } = answers.find((q) => q.id === id)!;
    if (!answer.includes(word)) throw new Error(`Question ${id} has no "${word}"`);
    return grade(id, answer.replace(word, heard)).level;
  };
  for (const [id, word, heard] of [
    [18, 'whereinto', 'wear in to'], [18, 'whereinto', 'where in too'], [33, 'wherein', 'were in'],
    [69, 'thereunto', 'their unto'], [18, 'righteousness', 'righteous ness'], [94, 'ingrafting', 'engrafting'],
  ] as const) check(`"${heard}" is "${word}"`, swap(id, word, heard) === 'gold');
  for (const [id, word, heard] of [
    [18, 'whereinto', 'were not'], [18, 'whereinto', 'in which'], [18, 'whereinto', 'wherein'], [33, 'wherein', 'whereby'],
  ] as const) check(`"${heard}" is not "${word}"`, swap(id, word, heard) !== 'gold');

  const q18 = answers.find((q) => q.id === 18)!.answer.replace('whereinto', 'wear in to');
  check('switched off, it is not forgiven', gradeAnswer({ id: 18 }, q18, false).level !== 'gold');

  for (const [id, word, heard] of [
    [18, 'all actual', 'the lateral'], [18, 'all actual', 'a factual'], [33, 'imputed', 'in pewter'],
    [33, 'pardoneth', 'pardon if'], [94, 'ingrafting', 'in drafting'], [35, 'Sanctification', 'Sank to vacation'],
  ] as const) check(`"${heard}", out of place, is "${word}"`, swap(id, word, heard) === 'gold');
  const slips = `corruption destruction, corruption pollution, original initial, original ordinary, commonly usually,
    transgressions offences, transgressions trespasses, transgressions violations, righteousness goodliness, proceed derive,
    imputed credited, imputed imparted, conformity compliance, unchangeable immutable, infinite limitless, eternal timeless,
    preserving protecting, governing guiding, creatures animals, persuade convince, renewing restoring, assurance certainty,
    increase growth, perseverance persistence, perseverance endurance, apprehension comprehension, endeavour effort,
    obedience submission, signify symbolise, signify represent, benefits blessings, engagement commitment,
    acknowledgment recognition, agreeable acceptable, humiliation humbling, exaltation elevation, salvation deliverance,
    distinct different, particular specific, everlasting endless, misery suffering, communion community,
    communion connection, posterity prosperity`.split(',').map((pair) => pair.trim().split(' '));
  const passed = answers.flatMap(({ id, answer }) =>
    slips
      .filter(([word, said]) => new RegExp(`\\b${word}\\b`).test(answer) && grade(id, answer.replace(word, said)).level === 'gold')
      .map(([word, said]) => `${id}: ${said} for ${word}`)
  );
  check('another real word with a like meaning or sound is still a mistake', passed.length === 0, passed);

  const wrong: string[] = [];
  for (const { id, answer } of answers) {
    for (const [modern, ...old] of dictionary.oldForms) {
      for (const word of old) {
        const said = answer.replace(new RegExp(`\\b${word}\\b`, 'i'), modern);
        if (said !== answer && grade(id, said).level === 'gold') wrong.push(`${id}: ${modern} for ${word}`);
      }
    }
    const words = answer.split(' ');
    words.forEach((word, i) => {
      if (grade(id, words.filter((_, j) => j !== i).join(' ')).level === 'gold') wrong.push(`${id}: without ${word}`);
    });
  }
  check('a modern form or a word left out never gets Gold, in any answer', wrong.length === 0, wrong);
}

console.log(failures === 0 ? '\nall scoring checks passed' : `\n${failures} scoring check(s) FAILED`);
process.exit(failures === 0 ? 0 : 1);
