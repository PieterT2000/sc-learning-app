/**
 * The lines that never change, recorded once and shipped in public/voice. They start at once, work
 * offline and use none of the monthly allowance. After changing one of these lines, a question, an answer, the voice or
 * a pause, run `npm run record-voice` (`npm run test:voice` fails until then).
 */
import seed from './seed.json';
import { DEFAULT_RATE, voiceRequest } from './googleVoice';

export const LINES = {
  sessionDone: "That's this session's questions done. Nicely done.",
  noAnswer: "I didn't catch that. Let's try again.",
  typeInstead: 'Still not catching that. You can type the answer instead.',
  tooLong: "That went over two minutes, so let's try the question again. Next time, you can tap the screen to pause and have a think.",
  micSecond: 'Now say it a second time.',
  micThird: 'And once more.',
} as const;

/** What briefVerdict() in lib/scoring.ts says. Copied, so that Home doesn't load the grading dictionary. */
const VERDICTS = ['Gold. Word perfect.', 'Silver.', 'Bronze.', 'No grade yet.'];

export const ANSWER_RATE = 0.9;
export const answerLine = (answer: string) => `The answer is. ${answer}`;

interface Line {
  text: string;
  rate: number;
}
const line = (text: string): Line => ({ text, rate: DEFAULT_RATE });

/** Saved on the device for offline use (components/RegisterServiceWorker.tsx). */
export const OFFLINE_LINES: Line[] = [...seed.map((q) => q.question), ...Object.values(LINES), ...VERDICTS].map(line);
/** Longer and heard less often, so each is saved once it has been played. */
const ANSWERS: Line[] = seed.map((q) => ({ text: answerLine(q.answer), rate: ANSWER_RATE }));
export const RECORDED_LINES: Line[] = [...OFFLINE_LINES, ...ANSWERS];

const key = (text: string, rate: number) => `${rate}|${text}`;
const recorded = new Set(RECORDED_LINES.map((l) => key(l.text, l.rate)));

/** FNV-1a. */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Where a line's recording is, or null if it has none. Named after the request that made it, so a file never goes stale. */
export const recordedPath = (text: string, rate: number): string | null =>
  recorded.has(key(text, rate)) ? `/voice/${hash(JSON.stringify(voiceRequest(text, rate).body))}.mp3` : null;
