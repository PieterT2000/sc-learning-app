/** Checks that every fixed line has its recording, and that nothing else is shipped. Run: npm run test:voice */
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { DEFAULT_RATE, voiceRequest } from './googleVoice';
import { LEVEL_LABELS, type Level } from './levels';
import { RECORDED_LINES, recordedPath } from './recordedSpeech';
import { briefVerdict, type Grade } from './scoring';

const paths = RECORDED_LINES.map((l) => recordedPath(l.text, l.rate)!.replace('/voice/', ''));
assert.equal(new Set(paths).size, paths.length, 'no two lines share a file');
assert.deepEqual(readdirSync('public/voice').sort(), [...paths].sort(), 'the recordings match the lines: run `npm run record-voice`');
for (const p of paths) assert.ok(statSync(`public/voice/${p}`).size > 1000, `${p} has sound in it`);

for (const level of Object.keys(LEVEL_LABELS) as Level[])
  assert.ok(recordedPath(briefVerdict({ level } as Grade), DEFAULT_RATE), `the ${level} verdict is recorded`);
assert.equal(recordedPath('Something else.', DEFAULT_RATE), null);

const gold = voiceRequest('Gold. Word perfect.', DEFAULT_RATE).body.input;
assert.equal(gold.ssml, '<speak>Gold.<break time="600ms"/> Word perfect.</speak>');
const quote = voiceRequest('You missed “a & b”.', DEFAULT_RATE);
assert.equal(quote.body.input.ssml, '<speak>You missed <break time="250ms"/>“a &amp; b”.<break time="250ms"/></speak>');
assert.equal(quote.chars, quote.body.input.ssml!.length);

console.log('all recorded voice checks passed');
