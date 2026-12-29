/**
 * Whisper "hears" stock subtitle phrases in silence. Long thinking pauses put
 * plenty of silence in a recording, and those phrases would be scored as extra
 * words.
 *
 * Confidence scores don't help here: Whisper returns these segments with a low
 * no_speech_prob and a good avg_logprob. So we match the phrases themselves -
 * a segment is dropped only if it is nothing but one of them, and none of them
 * can be a line of the catechism.
 */
const HALLUCINATED_SEGMENTS = [
  /^thank you( so much| very much)?[.!]*$/i,
  /^thank(s| you)( so much)? for (watching|listening)[.!]*$/i,
  /^(please )?(like and )?subscribe[.!]*$/i,
  /^(subtitles?|transcription|transcribed) (by|provided by)\b.*$/i,
  /^bye[.!]*$/i,
  /^[.\s]*$/,
];

// Never genuine, so removed even when it shares a segment with real words.
const ALWAYS_STRIP = /subtitles by the amara\.org community[.!]*/gi;

export function cleanTranscript(data: {
  text?: string;
  segments?: Array<{ text?: string }>;
}): string {
  const segments = data.segments?.length ? data.segments : [{ text: data.text }];
  return segments
    .map((s) => (s.text ?? '').replace(ALWAYS_STRIP, '').trim())
    .filter((text) => !HALLUCINATED_SEGMENTS.some((re) => re.test(text)))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}
