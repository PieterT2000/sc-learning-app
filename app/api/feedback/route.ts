import { NextRequest, NextResponse } from 'next/server';
import { FEEDBACK_MODEL, MAX_LISTED_MISSING } from '@/lib/scoringConfig';

// Node runtime to match /api/transcribe - same reasoning (reliable fetch +
// FormData, and the design doc's Edge migration can happen later for both).
export const runtime = 'nodejs';

const SYSTEM_PROMPT =
  'You give a learner brief, warm feedback on their spoken recitation of a ' +
  'Westminster Shorter Catechism answer. The level they reached and the lists ' +
  'of missing and added words have ALREADY been decided by an exact checker and ' +
  'are authoritative: never contradict them, never re-grade, never state a ' +
  'percentage or score. The app announces the level itself, so do not repeat ' +
  'it. Do not add theological commentary or explain doctrine. In 1-2 plain ' +
  'sentences, tell them how what they said lines up with the answer and what to ' +
  'change to do better next time. Never quote more than about four missing ' +
  'words; if a large part of the answer is gone, say roughly how much was ' +
  'missing and tell them to relearn the whole answer, do not list the words. ' +
  'Never recite the canonical answer; the app reads it out when the learner ' +
  'wants that. ' +
  'Address them as "you". Write plain prose only - no markdown, bold, bullet ' +
  'points, or headings. This will be read aloud, so no lists or symbols.';

/** What each level means, and so what the next step up is. */
const LEVELS: Record<string, string> = {
  none: 'Level reached: none yet. Some key words are missing.',
  easy: 'Level reached: Easy. Every key word is there, but not in the order of the answer. Next step: the same words in order.',
  medium:
    'Level reached: Medium. Every key word is there in order. Next step: every word exactly, including the small ones.',
};

/**
 * Phrases the deterministic result as natural feedback. Every failure path
 * returns 200 with `{ feedback: null }` so the client falls back to its own
 * template rather than surfacing an error.
 */
export async function POST(req: NextRequest) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return NextResponse.json({ feedback: null });

  try {
    const body = await req.json();
    const {
      level,
      reference,
      transcript,
      missingKeyWords = [],
      extraKeyWords = [],
      keyWordsMatched,
      keyWordsTotal,
      wordChanges,
    } = body ?? {};

    if (!Object.hasOwn(LEVELS, level) || !reference || typeof transcript !== 'string') {
      return NextResponse.json({ feedback: null });
    }

    const facts = [
      LEVELS[level],
      `Canonical answer: "${reference}"`,
      `What the learner said: "${transcript || '(nothing was captured)'}"`,
      missingKeyWords.length > MAX_LISTED_MISSING
        ? `A large part of the answer was missing: they had ${keyWordsMatched} of ${keyWordsTotal} key words. Do NOT list the missing words; tell them how much was missing and to relearn the whole answer.`
        : missingKeyWords.length
          ? `Key words they did not say: ${missingKeyWords.join(', ')}.`
          : null,
      level === 'medium' && wordChanges ? `Word-for-word differences: ${wordChanges}.` : null,
      extraKeyWords.length
        ? `Words they added that are not in the answer: ${extraKeyWords.join(', ')}.`
        : null,
    ]
      .filter(Boolean)
      .join('\n');

    const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: FEEDBACK_MODEL,
        temperature: 0.3,
        // gpt-oss models spend "reasoning" tokens before the reply; keep that
        // minimal (we've already done the thinking) and leave generous room
        // for the answer so it never truncates mid-sentence.
        reasoning_effort: 'low',
        max_tokens: 400,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: facts },
        ],
      }),
    });

    if (!groqRes.ok) {
      console.error('Feedback LLM error:', groqRes.status, await groqRes.text());
      return NextResponse.json({ feedback: null });
    }

    const data = await groqRes.json();
    const feedback: string | null = data?.choices?.[0]?.message?.content?.trim() || null;
    return NextResponse.json({ feedback });
  } catch (err) {
    console.error('Feedback route failed:', err);
    return NextResponse.json({ feedback: null });
  }
}
