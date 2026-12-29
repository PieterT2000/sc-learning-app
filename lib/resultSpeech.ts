import { ANSWER_RATE, answerLine } from './recordedSpeech';
import { briefVerdict, type Grade } from './scoring';
import type { Settings } from './progressStore';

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
}

/**
 * The parts to read out. With one level for both, Full says the feedback sentence and Limited only the grade (the
 * marked words can't be spoken); with the heard level chosen apart, Full adds the catechism answer and Limited says
 * the feedback sentence.
 */
export function spokenParts(s: Settings): SpokenParts {
  if (s.separateFeedback) {
    return { tip: s.heardLevel !== 'none', correct: s.heardLevel === 'full' };
  }
  return { tip: s.feedbackLevel === 'full', correct: false };
}

/**
 * What to say out loud about a graded answer: the grade, then how to improve it and the catechism answer, as
 * chosen. When most of an answer is missing, the answer itself is how to improve it.
 */
export function resultUtterances(grade: Grade, correctAnswer: string, say: SpokenParts): Utterance[] {
  const utterances: Utterance[] = [{ text: briefVerdict(grade) }];
  // Gold has nothing to improve, and its verdict already says so.
  if (say.tip && grade.level !== 'gold' && !grade.answerAsFeedback) {
    utterances.push({ text: grade.feedback });
  }

  if (say.correct || (say.tip && grade.answerAsFeedback)) {
    utterances.push({ text: answerLine(correctAnswer), rate: ANSWER_RATE });
  }

  return utterances;
}
