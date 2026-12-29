/**
 * What the app asks Google Cloud Text-to-Speech for. The live route (app/api/tts) and the recordings
 * (scripts/record-voice.ts) both use it, so a recorded line and a live one sound the same.
 */
import { pauseAroundQuotes } from './speechPauses';

// Other kinds than WaveNet have a different free allowance: see MONTHLY_CHARS in lib/voiceAllowance.ts.
const VOICE = 'en-GB-Wavenet-B';

export const DEFAULT_RATE = 0.95;

// How long to stop before and after a quoted phrase, so it's clear where the quote is.
const QUOTE_PAUSE = '<break time="250ms"/>';
// Lets "Gold" land before "Word perfect".
const GOLD_PAUSE = '<break time="600ms"/>';

const xmlEscape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The body of a text:synthesize request, and how many characters Google counts for it. */
export function voiceRequest(text: string, rate: number) {
  // Google counts the tags as characters too, so they are sent only when there is a pause to add.
  const paused = pauseAroundQuotes(xmlEscape(text), QUOTE_PAUSE).replace(/^Gold\. /, `Gold.${GOLD_PAUSE} `);
  const ssml = `<speak>${paused}</speak>`;
  const hasPause = paused.includes('<break');
  return {
    chars: (hasPause ? ssml : text).length,
    body: {
      input: hasPause ? { ssml } : { text },
      voice: { languageCode: 'en-GB', name: VOICE },
      audioConfig: { audioEncoding: 'MP3', speakingRate: Math.min(1.5, Math.max(0.5, rate)) },
    },
  };
}
