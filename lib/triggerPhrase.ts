/**
 * The words that finish an answer in hands-free mode: "I'm done".
 *
 * No catechism answer may contain them (bare "done" would not do: Q103 has
 * "thy will be done"). scoring.selftest.ts checks all 107.
 */
const PHRASE = String.raw`\bi(?:['’]?m|[\s,]+am)[\s,]+done\b`;
const ANYWHERE = new RegExp(PHRASE, 'i');
const AT_END = new RegExp(String.raw`(?:[\s,;:–—-]*${PHRASE}[\s.,!?…]*)+$`, 'i');

export function containsTriggerPhrase(text: string): boolean {
  return ANYWHERE.test(text);
}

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

/** Takes "I'm done" off the end of a transcript, so it isn't graded as part of the answer. */
export function stripTriggerPhrase(transcript: string): { text: string; found: boolean } {
  const text = transcript.replace(AT_END, '').trim();
  return { text, found: text !== transcript.trim() };
}
