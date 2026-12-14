import { briefVerdict, type ScoreResult } from './scoring';
import { fetchFeedbackText } from './feedbackClient';
import {
  feedbackLevelIsFull,
  feedbackLevelReadsAnswer,
  type FeedbackLevel,
} from './feedbackLevels';

export interface Utterance {
  text: string;
  rate?: number;
}

/**
 * What to say out loud about a scored answer, at the chosen feedback level.
 * For full Easy/Medium feedback this waits for the LLM phrasing (which falls
 * back to the template) and hands it to `onFeedback` so the screen matches.
 */
export async function resultUtterances(
  scored: ScoreResult,
  correctAnswer: string,
  answerText: string,
  level: FeedbackLevel,
  onFeedback: (feedback: string) => void
): Promise<Utterance[]> {
  const full = feedbackLevelIsFull(level);
  const utterances: Utterance[] = [];

  if (scored.mode === 'hard') {
    if (scored.exact) utterances.push({ text: 'Word perfect. One hundred percent.' });
    else if (full) utterances.push({ text: `${scored.scorePercent} percent. ${scored.breakdown}` });
    else utterances.push({ text: briefVerdict(scored) });
  } else if (full) {
    const feedback = await fetchFeedbackText(scored, correctAnswer, answerText);
    onFeedback(feedback);
    utterances.push({ text: feedback });
  } else {
    utterances.push({ text: briefVerdict(scored) });
  }

  if (feedbackLevelReadsAnswer(level)) {
    utterances.push({ text: `The answer is. ${correctAnswer}`, rate: 0.9 });
  }

  return utterances;
}
