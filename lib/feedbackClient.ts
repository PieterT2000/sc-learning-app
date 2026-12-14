import type { Grade } from './scoring';

const FEEDBACK_TIMEOUT_MS = 7000;

/**
 * Hybrid feedback: the deterministic engine has already decided the level and
 * exactly what's missing or added. This asks the server to phrase those same
 * facts as a natural sentence or two via a Groq LLM, so hands-free mode has
 * something worth reading aloud.
 *
 * Any failure (no API key, network, rate limit, timeout, malformed response)
 * falls back to `grade.feedback`, the deterministic template - the caller
 * always gets usable text, and the hands-free loop never stalls waiting.
 */
export async function fetchFeedbackText(
  grade: Grade,
  reference: string,
  transcript: string
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FEEDBACK_TIMEOUT_MS);

  try {
    const res = await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        level: grade.level,
        reference,
        transcript,
        missingKeyWords: grade.missingKeyWords,
        extraKeyWords: grade.extraKeyWords,
        keyWordsMatched: grade.keyWordsMatched,
        keyWordsTotal: grade.keyWordsTotal,
        wordChanges: grade.wordChanges,
      }),
    });
    if (!res.ok) return grade.feedback;

    const data = (await res.json()) as { feedback?: unknown };
    return typeof data.feedback === 'string' && data.feedback.trim()
      ? data.feedback.trim()
      : grade.feedback;
  } catch {
    return grade.feedback;
  } finally {
    clearTimeout(timer);
  }
}
