import { briefVerdict, type Grade } from './scoring';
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
 * The grade comes first. Full feedback on an ungraded answer waits for the LLM
 * phrasing (which falls back to the template) and hands it to `onFeedback` so
 * the screen matches.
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
  if (feedbackLevelIsFull(level) && grade.level !== 'gold') {
    let { feedback } = grade;
    // For Bronze and Silver the template says exactly what the next grade needs.
    // The LLM is only asked to explain a miss.
    if (grade.level === 'none') {
      feedback = await fetchFeedbackText(grade, correctAnswer, answerText);
      onFeedback(feedback);
    }
    utterances.push({ text: feedback });
  }

  if (feedbackLevelReadsAnswer(level)) {
    utterances.push({ text: `The answer is. ${correctAnswer}`, rate: 0.9 });
  }

  return utterances;
}
