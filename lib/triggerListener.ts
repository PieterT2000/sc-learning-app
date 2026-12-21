/**
 * Listens for voice commands while an answer is being recorded: the bottom
 * buttons' labels, "Submit", "Skip", "Restart" and "End session".
 *
 * Each time the speaker pauses, what was said since the last pause is sent to
 * speech-to-text; if it is a command, `onHeard` is called and listening stops. A second
 * recorder on the same microphone stream cuts those pieces out, so the answer's
 * own recording is untouched.
 *
 * The browser's built-in speech recognition can't be used for this: on Android
 * it can't share the microphone with a recording.
 */
import { createPhraseDetector, parseVoiceCommand, type VoiceCommand } from './triggerPhrase';
import { transcribeSnippet } from './transcribeAudio';
import { extensionForMimeType, labelAudio } from './audioFormat';

export interface TriggerListener {
  /** Feed every voice-activity sample: is the speaker talking at time `now` (ms)? */
  sample: (speaking: boolean, now: number) => void;
  stop: () => void;
}

/** A pause this long ends a phrase. Longer than the gaps between words. */
const PAUSE_MS = 600;
/** Sounds shorter than this (a cough, a knock) aren't worth sending. */
const MIN_SPEECH_MS = 250;

/** Calls `onHeard` once, with the first command that comes back. */
export function startTriggerListener(
  stream: MediaStream,
  mimeType: string,
  onHeard: (command: VoiceCommand) => void
): TriggerListener {
  const phraseEnded = createPhraseDetector(PAUSE_MS, MIN_SPEECH_MS);
  let stopped = false;
  let checking = false;
  let waiting: Blob | null = null; // the latest phrase, if a check was already running

  const record = () => {
    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(stream, {
      ...(mimeType ? { mimeType } : {}),
      audioBitsPerSecond: 32_000,
    });
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = () => void check(new Blob(chunks, { type: mimeType || 'audio/webm' }));
    recorder.start();
    return recorder;
  };

  let recorder = record();

  const stop = () => {
    if (stopped) return;
    stopped = true;
    waiting = null;
    recorder.onstop = null;
    if (recorder.state !== 'inactive') recorder.stop();
  };

  async function check(phrase: Blob) {
    if (stopped) return;
    if (checking) {
      waiting = phrase;
      return;
    }
    checking = true;
    try {
      const { blob } = await labelAudio(phrase);
      const text = await transcribeSnippet(blob, `phrase.${extensionForMimeType(blob.type)}`);
      const command = parseVoiceCommand(text);
      if (!stopped && command) {
        stop();
        onHeard(command);
      }
    } catch (err) {
      // Not fatal: the waiting time and the buttons still work.
      console.warn('Could not check for a voice command:', err);
    } finally {
      checking = false;
      const next = waiting;
      waiting = null;
      if (next) void check(next);
    }
  }

  return {
    sample: (speaking, now) => {
      if (stopped || !phraseEnded(speaking, now)) return;
      // Start the next piece before stopping this one, so nothing is missed.
      const finished = recorder;
      recorder = record();
      finished.stop();
    },
    stop,
  };
}
