import { briefVerdict, type Grade } from './scoring';
import { fetchFeedbackText } from './feedbackClient';
import type { Settings } from './progressStore';
import { AI_FEEDBACK_ENABLED } from './scoringConfig';

export interface Utterance {
  text: string;
  rate?: number;
}

/** Which parts of a result are read out after the grade, which always is. */
export interface SpokenParts {
  /** How to improve the answer: the feedback sentence. */
  tip: boolean;
  /** The catechism answer. */
  correct: boolean;
  /** The catechism answer when most of the answer given was missing, since it is then the feedback. */
  answerAsTip: boolean;
}

/**
 * The parts to read out. With one level for both, Full says the feedback sentence and Limited only the grade (the
 * marked words can't be spoken); with the heard level chosen apart, Full adds the catechism answer and Limited says
 * the feedback sentence.
 */
export function spokenParts(s: Settings): SpokenParts {
  if (s.separateFeedback) {
    const said = s.heardLevel !== 'none';
    return { tip: said, correct: s.heardLevel === 'full', answerAsTip: said };
  }
  return { tip: s.feedbackLevel === 'full', correct: false, answerAsTip: s.feedbackLevel !== 'none' };
}

/**
 * What to say out loud about a graded answer: the grade, then how to improve it and the catechism answer, as
 * chosen. When most of an answer is missing, the answer itself is how to improve it. With AI feedback switched on,
 * an ungraded answer waits for the model's phrasing (which falls back to the fixed sentences) and hands it to
 * `onFeedback`.
 */
export async function resultUtterances(
  grade: Grade,
  correctAnswer: string,
  answerText: string,
  say: SpokenParts,
  onFeedback: (feedback: string) => void
): Promise<Utterance[]> {
  const utterances: Utterance[] = [{ text: briefVerdict(grade) }];
  // Gold has nothing to improve, and its verdict already says so.
  if (say.tip && grade.level !== 'gold' && !grade.answerAsFeedback) {
    let { feedback } = grade;
    // For Bronze and Silver the fixed sentences say exactly what the next grade
    // needs. The model is only ever asked to explain a miss.
    if (AI_FEEDBACK_ENABLED && grade.level === 'none') {
      feedback = await fetchFeedbackText(grade, correctAnswer, answerText);
      onFeedback(feedback);
    }
    utterances.push({ text: feedback });
  }

  if (say.correct || (say.answerAsTip && grade.answerAsFeedback)) {
    utterances.push({ text: `The answer is. ${correctAnswer}`, rate: 0.9 });
  }

  return utterances;
}
