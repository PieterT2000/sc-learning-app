import { briefVerdict, type Grade } from './scoring';
import { fetchFeedbackText } from './feedbackClient';
import type { FeedbackLevel } from './feedbackLevels';
import { AI_FEEDBACK_ENABLED } from './scoringConfig';

export interface Utterance {
  text: string;
  rate?: number;
}

/**
 * What to say out loud about a graded answer. The grade comes first; Full adds
 * the feedback sentence (word chips can't be spoken, so Limited says the same
 * as None), and `readAnswer` adds the catechism answer. When most of an answer
 * is missing, the answer itself is the feedback, so it is read out at Full and
 * Limited, but not at None. With AI feedback switched on, full feedback on an ungraded answer waits
 * for the model's phrasing (which falls back to the fixed sentences) and hands
 * it to `onFeedback` so the screen matches.
 */
export async function resultUtterances(
  grade: Grade,
  correctAnswer: string,
  answerText: string,
  level: FeedbackLevel,
  readAnswer: boolean,
  onFeedback: (feedback: string) => void
): Promise<Utterance[]> {
  const utterances: Utterance[] = [];

  utterances.push({ text: briefVerdict(grade) });
  if (level === 'full' && grade.level !== 'gold' && !grade.answerAsFeedback) {
    let { feedback } = grade;
    // For Bronze and Silver the fixed sentences say exactly what the next grade
    // needs. The model is only ever asked to explain a miss.
    if (AI_FEEDBACK_ENABLED && grade.level === 'none') {
      feedback = await fetchFeedbackText(grade, correctAnswer, answerText);
      onFeedback(feedback);
    }
    utterances.push({ text: feedback });
  }

  if (readAnswer || (grade.answerAsFeedback && level !== 'none')) {
    utterances.push({ text: `The answer is. ${correctAnswer}`, rate: 0.9 });
  }

  return utterances;
}
