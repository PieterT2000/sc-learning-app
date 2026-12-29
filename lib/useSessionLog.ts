'use client';

/**
 * Keeps the list of answers given in one session, for the end-of-session
 * summary, and records each one to progress. Ref-backed, so the functions are
 * stable and safe to call from long-running async loops.
 */
import { useCallback, useRef } from 'react';
import { updateAndroidWidgets } from './androidWidgets';
import type { Grade } from './scoring';
import {
  recordAnswer,
  type CatechismQuestion,
  type Mark,
} from './progressStore';
import { activeSessionId, logEvent } from './sessionStore';

export interface SessionAnswer {
  question: CatechismQuestion;
  result: Grade;
  transcript: string;
  /** Typed or edited in the text box, not graded as heard. */
  typed: boolean;
  /** How the question was marked before the session first asked it, and now. */
  before: Mark;
  after: Mark;
}

export function useSessionLog() {
  const answersRef = useRef<SessionAnswer[]>([]);

  /** `box`: the answer was typed or edited in the text box, not graded as heard. */
  const record = useCallback((question: CatechismQuestion, result: Grade, transcript: string, box = false) => {
    const { before, after } = recordAnswer(question.id, result.level, result.diffs, activeSessionId());
    logEvent({ kind: 'answer', q: question.id, level: result.level, ...(box && { box }) });
    void updateAndroidWidgets();
    const earlier = answersRef.current.find((a) => a.question.id === question.id);
    // A repeated question keeps its latest answer and its starting mark.
    answersRef.current = [
      ...answersRef.current.filter((a) => a !== earlier),
      { question, result, transcript, typed: box, before: earlier?.before ?? before, after },
    ];
  }, []);

  const answers = useCallback(() => answersRef.current, []);

  return { record, answers };
}
