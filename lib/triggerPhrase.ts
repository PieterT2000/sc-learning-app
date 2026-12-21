/**
 * Splits voice activity into phrases. Feed it every sample; it returns true
 * once, when at least `minSpeechMs` of speech has been followed by `pauseMs`
 * of quiet.
 */
export function createPhraseDetector(pauseMs: number, minSpeechMs: number) {
  let began: number | null = null;
  let heard = 0; // when speech was last heard
  return (speaking: boolean, now: number): boolean => {
    if (speaking) {
      began ??= now;
      heard = now;
      return false;
    }
    if (began === null || now - heard < pauseMs) return false;
    const length = heard - began;
    began = null;
    return length >= minSpeechMs;
  };
}

const SUBMIT_AT_END = /[\s,;:–—-]*\bsubmit\b[\s.,!?…]*$/i;

/**
 * Takes the spoken "Submit" off the end of the answer's recording, so it isn't
 * graded as part of the answer. Only one: an answer can say "submit" too (Q103).
 */
export function stripSubmit(transcript: string): { text: string; found: boolean } {
  const text = transcript.replace(SUBMIT_AT_END, '').trim();
  return { text, found: text !== transcript.trim() };
}

/** The bottom buttons' labels while an answer is being recorded. */
export type VoiceCommand = 'submit' | 'skip' | 'restart' | 'end session';
const COMMANDS: VoiceCommand[] = ['submit', 'skip', 'restart', 'end session'];

/**
 * A command is a button's label said on its own between two pauses, so the
 * same words inside an answer ("and submit to his will") are never taken for one.
 */
export function parseVoiceCommand(phrase: string): VoiceCommand | null {
  const plain = phrase
    .toLowerCase()
    .replace(/[^a-z ]+/g, ' ') // "Re-start." is "re start"
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^re start$/, 'restart');
  return COMMANDS.find((c) => c === plain) ?? null;
}
