'use client';

/**
 * Keeps the list of answers given in one session, for the end-of-session
 * summary, and records each one to progress. Ref-backed, so the functions are
 * stable and safe to call from long-running async loops. `progress` is state,
 * so the question bar repaints as answers come in.
 */
import { useCallback, useRef, useState } from 'react';
import type { Grade } from './scoring';
import {
  loadProgress,
  recordAnswer,
  type CatechismQuestion,
  type Mark,
} from './progressStore';

export interface SessionAnswer {
  question: CatechismQuestion;
  result: Grade;
  transcript: string;
  /** How the question was marked before the session first asked it, and now. */
  before: Mark;
  after: Mark;
}

export function useSessionLog() {
  const answersRef = useRef<SessionAnswer[]>([]);
  const [progress, setProgress] = useState(loadProgress);

  const record = useCallback((question: CatechismQuestion, result: Grade, transcript: string) => {
    const { before, after } = recordAnswer(question.id, result.level);
    setProgress(loadProgress());
    const earlier = answersRef.current.find((a) => a.question.id === question.id);
    // A repeated question keeps its latest answer and its starting mark.
    answersRef.current = [
      ...answersRef.current.filter((a) => a !== earlier),
      { question, result, transcript, before: earlier?.before ?? before, after },
    ];
  }, []);

  /** Swap in the LLM-phrased feedback when it arrives, so the summary matches. */
  const addFeedback = useCallback((questionId: number, feedback: string) => {
    answersRef.current = answersRef.current.map((a) =>
      a.question.id === questionId ? { ...a, result: { ...a.result, feedback } } : a
    );
  }, []);

  const answers = useCallback(() => answersRef.current, []);

  return { record, addFeedback, answers, progress };
}
