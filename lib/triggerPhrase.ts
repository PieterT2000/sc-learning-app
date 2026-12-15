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

const BARE_DONE_AT_END = /[\s,;:–—-]*\bdone\b[\s.,!?…]*$/i;

/**
 * Takes "I'm done" off the end of a transcript, so it isn't graded as part of
 * the answer. With `bare`, a lone "done" at the end goes too (for when the
 * answer was finished by saying "done" on its own).
 */
export function stripTriggerPhrase(
  transcript: string,
  { bare = false }: { bare?: boolean } = {}
): { text: string; found: boolean } {
  let text = transcript.replace(AT_END, '').trim();
  if (bare && text === transcript.trim()) text = text.replace(BARE_DONE_AT_END, '').trim();
  return { text, found: text !== transcript.trim() };
}

export type VoiceCommand = 'done' | 'skip' | 'restart' | 'end';

/**
 * What each command can be said as. A command only counts when it is the whole
 * phrase between two pauses, so the same words inside an answer ("Thy will be
 * done") are never taken for one.
 */
const COMMANDS: Array<[VoiceCommand, RegExp]> = [
  ['done', /^(?:done|i(?: ?'?m| am) done)$/],
  ['skip', /^skip(?: (?:it|this|the|question|this question|the question))?$/],
  ['restart', /^(?:restart|re start|start over)(?: (?:it|this|the|question|this question|the question))?$/],
  ['end', /^end (?:the |this |my )?session$/],
];

/** "I'm done" also counts at the end of a phrase, so it can follow the answer in one breath. */
export function parseVoiceCommand(phrase: string): VoiceCommand | null {
  const plain = phrase
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/[^a-z' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  for (const [command, pattern] of COMMANDS) if (pattern.test(plain)) return command;
  return stripTriggerPhrase(phrase).found ? 'done' : null;
}
