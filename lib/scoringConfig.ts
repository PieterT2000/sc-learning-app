/**
 * Tunable knobs for grading. Everything about particular words and questions
 * (synonyms, old forms, key ideas) lives in gradingDictionary.json.
 */

/**
 * Small words Bronze looks past, so "word from God" can match "word of God".
 * Words that can carry an idea ("will", "may", "this", "all") stay.
 */
export const SKIPPED_IN_BRONZE: ReadonlySet<string> = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'so', 'as',
  'is', 'are', 'was', 'were', 'be', 'been', 'am',
  'to', 'of', 'in', 'on', 'at', 'by', 'for', 'from', 'with', 'into', 'upon',
  'he', 'him', 'his', 'she', 'her', 'it', 'its', 'they', 'them', 'their',
  'we', 'us', 'our', 'you', 'your', 'i', 'me', 'my',
]);

/** Adding one of these (when the answer has none there) reverses the meaning. */
export const NEGATIONS: ReadonlySet<string> = new Set([
  'not', 'never', 'isnt', 'arent', 'doesnt', 'dont', 'didnt', 'wasnt',
]);

/** Hesitations that are ignored altogether. */
export const FILLERS: ReadonlySet<string> = new Set(['um', 'umm', 'uh', 'er', 'erm', 'ah', 'hmm']);

/**
 * When more than this many required words are missing, feedback stops naming
 * them one at a time and summarises instead.
 */
export const MAX_LISTED_MISSING = 4;

/**
 * Groq LLM used to phrase the feedback (see app/api/feedback/route.ts). The
 * grader has already decided everything - the model only turns it into a
 * sentence, so a small fast model is the right call. Check the current
 * catalogue at https://console.groq.com/docs/models if this 404s.
 */
export const FEEDBACK_MODEL = 'openai/gpt-oss-20b';
