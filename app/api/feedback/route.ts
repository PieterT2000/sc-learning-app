import { NextRequest, NextResponse } from 'next/server';
import { AI_FEEDBACK_ENABLED, FEEDBACK_MODEL, MAX_LISTED_MISSING } from '@/lib/scoringConfig';
import { guard, tooLarge } from '@/lib/apiGuard';
import seed from '@/lib/seed.json';
import larger from '@/lib/seed-larger.json';

/** Only real catechism answers are sent to the model, so the route can't be used as a general chatbot. */
const ANSWERS = new Set([...seed, ...larger].map((q) => q.answer));
const MAX_TRANSCRIPT_LEN = 3000;

// Node runtime to match /api/transcribe - same reasoning (reliable fetch +
// FormData; both can move to Edge later).
export const runtime = 'nodejs';

const SYSTEM_PROMPT =
  'You give a learner brief, warm feedback on their spoken recitation of a ' +
  'Westminster Catechism answer that is not yet good enough for a ' +
  'grade. The list of what is missing has ALREADY been decided by an exact ' +
  'checker and is authoritative: never contradict it, never re-grade, never ' +
  'state a percentage or score. The app announces the result itself, so do not ' +
  'repeat it. Do not add theological commentary or explain doctrine. In 1-2 ' +
  'plain sentences, tell them what to add or fix. Never quote more than about ' +
  'four missing words. Never tell them they missed almost everything or must ' +
  'relearn the answer. Never recite the canonical answer; the app reads it out when the ' +
  'learner wants that. Address them as "you". Write plain prose only - no ' +
  'markdown, bold, bullet points, or headings. This will be read aloud, so no ' +
  'lists or symbols.';

/**
 * Phrases the deterministic result as natural feedback. Every failure path
 * returns 200 with `{ feedback: null }` so the client falls back to its own
 * template rather than surfacing an error.
 */
export async function POST(req: NextRequest) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!AI_FEEDBACK_ENABLED || !apiKey) return NextResponse.json({ feedback: null });
  const refused = guard(req, 'feedback');
  if (refused) return refused;
  if (tooLarge(req, 16_000)) return NextResponse.json({ feedback: null });

  try {
    const body = await req.json();
    const {
      reference,
      transcript,
      ideasCovered,
      ideasTotal,
      missingWords = [],
      negated,
    } = body ?? {};

    if (
      !ANSWERS.has(reference) ||
      typeof transcript !== 'string' ||
      transcript.length > MAX_TRANSCRIPT_LEN ||
      !Array.isArray(missingWords) ||
      !missingWords.every((w: unknown) => typeof w === 'string' && w.length < 40) ||
      ![ideasCovered, ideasTotal].every((n) => n === undefined || Number.isInteger(n))
    ) {
      return NextResponse.json({ feedback: null });
    }

    const facts = [
      `Canonical answer: "${reference}"`,
      `What the learner said: "${transcript || '(nothing was captured)'}"`,
      missingWords.length > MAX_LISTED_MISSING
        ? `They covered ${ideasCovered} of ${ideasTotal} key ideas. Do NOT list the missing words.`
        : missingWords.length
          ? `Key words they did not cover: ${missingWords.join(', ')}.`
          : null,
      negated
        ? 'They added a "not" or "never" that is not in the answer, which reverses its meaning.'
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
