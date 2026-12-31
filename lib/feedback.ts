/** Settings > Give feedback: a message to support, sent by email (app/api/feedback). */

export const MAX_FEEDBACK = 5000;

/** The message, tidied, or null if it isn't one. */
export function parseFeedback(raw: unknown): string | null {
  const text = typeof raw === 'string' ? raw.trim() : '';
  return text && text.length <= MAX_FEEDBACK ? text : null;
}

export async function sendFeedback(text: string): Promise<boolean> {
  try {
    const res = await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(20_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
