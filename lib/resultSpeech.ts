import { briefVerdict, type Grade } from './scoring';
import { fetchFeedbackText } from './feedbackClient';
import {
  feedbackLevelIsFull,
  feedbackLevelReadsAnswer,
  type FeedbackLevel,
} from './feedbackLevels';
import { AI_FEEDBACK_ENABLED } from './scoringConfig';

export interface Utterance {
  text: string;
  rate?: number;
}

/**
 * What to say out loud about a graded answer, at the chosen feedback level.
 * The grade comes first. When most of an answer is missing, the answer itself is
 * the feedback, so it is read out at every level. With AI feedback switched on,
 * full feedback on an ungraded answer waits for the model's phrasing (which
 * falls back to the fixed sentences) and hands it to `onFeedback` so the screen
 * matches.
 */
export async function resultUtterances(
  grade: Grade,
  correctAnswer: string,
  answerText: string,
  level: FeedbackLevel,
  onFeedback: (feedback: string) => void
): Promise<Utterance[]> {
  const utterances: Utterance[] = [];

  utterances.push({ text: briefVerdict(grade) });
  if (feedbackLevelIsFull(level) && grade.level !== 'gold' && !grade.answerAsFeedback) {
    let { feedback } = grade;
    // For Bronze and Silver the fixed sentences say exactly what the next grade
    // needs. The model is only ever asked to explain a miss.
    if (AI_FEEDBACK_ENABLED && grade.level === 'none') {
      feedback = await fetchFeedbackText(grade, correctAnswer, answerText);
      onFeedback(feedback);
    }
    utterances.push({ text: feedback });
  }

  if (feedbackLevelReadsAnswer(level) || grade.answerAsFeedback) {
    utterances.push({ text: `The answer is. ${correctAnswer}`, rate: 0.9 });
  }

  return utterances;
}
