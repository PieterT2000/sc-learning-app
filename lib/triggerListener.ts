/**
 * Listens for "I'm done" while an answer is being recorded, using the browser's
 * speech recognition alongside the recorder. It only listens for that phrase:
 * the answer itself is still transcribed by Groq (lib/transcribeAudio.ts),
 * which is far better with the catechism's vocabulary.
 *
 * Chrome, Edge and Android Chrome support it (Chrome sends the audio to Google).
 * Firefox doesn't, and Safari is unreliable; there the button still works.
 */
import { containsTriggerPhrase } from './triggerPhrase';

export interface TriggerListener {
  stop: () => void;
}

/** Errors that will only repeat if we start again. */
const GIVE_UP = new Set([
  'not-allowed',
  'service-not-allowed',
  'audio-capture',
  'network',
  'language-not-supported',
]);

const recognitionCtor = () =>
  typeof window === 'undefined'
    ? undefined
    : (window.SpeechRecognition ?? window.webkitSpeechRecognition);

export function canListenForTrigger(): boolean {
  return !!recognitionCtor();
}

/**
 * Calls `onHeard` once, as soon as the phrase turns up. `onUnavailable` is
 * called if recognition turns out not to work here.
 */
export function startTriggerListener(
  onHeard: () => void,
  onUnavailable: () => void
): TriggerListener | null {
  const Recognition = recognitionCtor();
  if (!Recognition) return null;

  const recognition = new Recognition();
  recognition.continuous = true;
  recognition.interimResults = true; // don't wait for the end of the sentence
  recognition.lang = navigator.language?.startsWith('en') ? navigator.language : 'en-GB';

  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    try {
      recognition.abort();
    } catch {
      /* already stopped */
    }
  };

  recognition.onresult = (event) => {
    if (stopped) return;
    let heard = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      heard += event.results[i][0].transcript;
    }
    if (!containsTriggerPhrase(heard)) return;
    stop();
    onHeard();
  };

  recognition.onerror = (event) => {
    const code = (event as Event & { error?: string }).error;
    if (stopped || !code || !GIVE_UP.has(code)) return; // 'no-speech' etc: just restart
    console.warn('Cannot listen for "I\'m done":', code);
    stop();
    onUnavailable();
  };

  // Recognition ends by itself after a quiet spell; keep it going until stopped.
  recognition.onend = () => {
    if (stopped) return;
    try {
      recognition.start();
    } catch (err) {
      console.warn('Could not restart listening for "I\'m done":', err);
    }
  };

  try {
    recognition.start();
  } catch (err) {
    console.warn('Could not listen for "I\'m done":', err);
    onUnavailable();
    return null;
  }

  return { stop };
}
