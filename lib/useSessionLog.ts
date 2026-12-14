'use client';

/**
 * Keeps the list of answers given in one session, for the end-of-session
 * summary, and records each one to progress. Ref-backed, so the functions are
 * stable and safe to call from long-running async loops.
 */
import { useCallback, useRef } from 'react';
import { progressPercent, type Mode, type ScoreResult } from './scoring';
import {
  newSessionId,
  recordAnswer,
  type CatechismQuestion,
  type MasteryStatus,
} from './progressStore';

export interface SessionAnswer {
  question: CatechismQuestion;
  result: ScoreResult;
  transcript: string;
  /** The 0-100 figure recorded to progress (see scoring.progressPercent). */
  percent: number;
  /** Mastery status in this mode before the session first asked it, and now. */
  before: MasteryStatus;
  after: MasteryStatus;
}

export function useSessionLog(mode: Mode) {
  const sessionIdRef = useRef<string | null>(null);
  const answersRef = useRef<SessionAnswer[]>([]);

  const record = useCallback(
    (question: CatechismQuestion, result: ScoreResult, transcript: string) => {
      sessionIdRef.current ??= newSessionId();
      const percent = progressPercent(result);
      const { before, after } = recordAnswer(mode, question.id, percent, sessionIdRef.current);
      const earlier = answersRef.current.find((a) => a.question.id === question.id);
      // A repeated question keeps its latest answer and its starting status.
      answersRef.current = [
        ...answersRef.current.filter((a) => a !== earlier),
        { question, result, transcript, percent, before: earlier?.before ?? before, after },
      ];
    },
    [mode]
  );

  /** Swap in the LLM-phrased feedback when it arrives, so the summary matches. */
  const addFeedback = useCallback((questionId: number, feedback: string) => {
    answersRef.current = answersRef.current.map((a) =>
      a.question.id === questionId && a.result.mode !== 'hard'
        ? { ...a, result: { ...a.result, feedback } }
        : a
    );
  }, []);

  const answers = useCallback(() => answersRef.current, []);

  return { record, addFeedback, answers };
}
