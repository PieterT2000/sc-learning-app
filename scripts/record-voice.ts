/**
 * Records the fixed lines (lib/recordedSpeech.ts) into public/voice. Run `npm run record-voice` with
 * GOOGLE_TTS_KEY in .env.local. It records only what is missing and deletes recordings no longer used. All of them
 * together take about 25,000 of Google's 4 million free characters a month, which the app's own count doesn't see.
 */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { voiceRequest } from '../lib/googleVoice';
import { RECORDED_LINES, recordedPath } from '../lib/recordedSpeech';

const DIR = 'public/voice';
const PER_MINUTE = 180; // Google allows 200

async function record(body: object): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': process.env.GOOGLE_TTS_KEY! },
      body: JSON.stringify(body),
    });
    if (res.ok) return Buffer.from(((await res.json()) as { audioContent: string }).audioContent, 'base64');
    if (attempt === 4 || (res.status !== 429 && res.status < 500)) throw new Error(`Google: ${res.status} ${await res.text()}`);
    await new Promise((r) => setTimeout(r, 20_000));
  }
}

async function main() {
  process.loadEnvFile('.env.local');
  mkdirSync(DIR, { recursive: true });
  const wanted = RECORDED_LINES.map(({ text, rate }) => ({ file: basename(recordedPath(text, rate)!), ...voiceRequest(text, rate) }));
  const missing = wanted.filter((w) => !existsSync(`${DIR}/${w.file}`));
  let chars = 0;
  await Promise.all(
    missing.map(async (w, i) => {
      await new Promise((r) => setTimeout(r, (i * 60_000) / PER_MINUTE));
      writeFileSync(`${DIR}/${w.file}`, await record(w.body));
      chars += w.chars;
    })
  );
  const keep = new Set(wanted.map((w) => w.file));
  const old = readdirSync(DIR).filter((f) => !keep.has(f));
  old.forEach((f) => rmSync(`${DIR}/${f}`));
  console.log(`${missing.length} recorded (${chars} characters), ${old.length} deleted, ${wanted.length} in all`);
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
