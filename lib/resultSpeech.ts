import { briefVerdict, LEVEL_LABELS, type Grade } from './scoring';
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
 * What to say out loud about a graded answer, at the chosen feedback level.
 * Full feedback names the level, then waits for the LLM phrasing (which falls
 * back to the template) and hands it to `onFeedback` so the screen matches.
 */
export async function resultUtterances(
  grade: Grade,
  correctAnswer: string,
  answerText: string,
  level: FeedbackLevel,
  onFeedback: (feedback: string) => void
): Promise<Utterance[]> {
  const utterances: Utterance[] = [];

  if (feedbackLevelIsFull(level) && grade.level !== 'hard') {
    const feedback = await fetchFeedbackText(grade, correctAnswer, answerText);
    onFeedback(feedback);
    const headline =
      grade.level === 'none' ? 'Not yet.' : `${LEVEL_LABELS[grade.level]} level.`;
    utterances.push({ text: headline }, { text: feedback });
  } else {
    utterances.push({ text: briefVerdict(grade) });
  }

  if (feedbackLevelReadsAnswer(level)) {
    utterances.push({ text: `The answer is. ${correctAnswer}`, rate: 0.9 });
  }

  return utterances;
}
