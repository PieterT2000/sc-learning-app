'use client';

import { useEffect, useState } from 'react';
import {
  loadProgress,
  loadSettings,
  getAllQuestions,
  getMarkCounts,
  getTotalQuestions,
  MARK_LABELS,
  saveSettings,
  type AnswerStyle,
  type ProgressState,
} from '@/lib/progressStore';
import { MARK_ORDER, MARK_STYLE } from './markStyles';
import { QuestionBar } from './QuestionBar';
import { DEFAULT_FEEDBACK_LEVEL, type FeedbackLevel } from '@/lib/feedbackLevels';
import { questionSetById, questionSetSize, ALL_SET_ID } from '@/lib/questionSets';

const ANSWER_STYLES: Array<{ id: AnswerStyle; label: string; description: string }> = [
  { id: 'hands-free', label: 'Hands-free', description: 'Listens, then checks by itself' },
  { id: 'review', label: 'Speak & edit', description: 'Fix the text before checking' },
];

const sectionLabel = 'mb-1.5 text-xs font-semibold tracking-[1px] text-muted';

export function HomeScreen({
  onBeginSession,
  onOpenSettings,
  onOpenPicker,
  onOpenProgress,
}: {
  onBeginSession: (
    feedbackLevel: FeedbackLevel,
    questionSetId: string,
    answerStyle: AnswerStyle
  ) => void;
  onOpenSettings: () => void;
  onOpenPicker: () => void;
  onOpenProgress: () => void;
}) {
  const [feedbackLevel, setFeedbackLevel] = useState<FeedbackLevel>(DEFAULT_FEEDBACK_LEVEL);
  const [questionSetId, setQuestionSetId] = useState<string>(ALL_SET_ID);
  const [progress, setProgress] = useState<ProgressState | null>(null);
  const [answerStyle, setAnswerStyle] = useState<AnswerStyle>('hands-free');

  // Read from localStorage only on the client, after mount, to avoid an
  // SSR/client markup mismatch (Next.js prerenders this page; localStorage
  // doesn't exist during that pass).
  useEffect(() => {
    setProgress(loadProgress());
    const s = loadSettings();
    setFeedbackLevel(s.feedbackLevel);
    setQuestionSetId(s.questionSetId);
    setAnswerStyle(s.answerStyle);
  }, []);

  const chooseStyle = (style: AnswerStyle) => {
    setAnswerStyle(style);
    saveSettings({ answerStyle: style });
  };

  const total = getTotalQuestions();
  const allIds = getAllQuestions().map((q) => q.id);
  const counts = progress
    ? getMarkCounts(progress)
    : { new: total, none: 0, bronze: 0, silver: 0, gold: 0 };

  const chosenSet = questionSetById(questionSetId);
  const setSize = questionSetSize(questionSetId);
  const estimatedMinutes = Math.max(1, Math.round(setSize * 0.6));

  return (
    <div className="flex flex-col">
      <div className="mb-1 flex justify-end">
        <button
          onClick={onOpenSettings}
          className="cursor-pointer border-0 bg-transparent p-1 text-[13px] text-muted"
        >
          ⚙ Settings
        </button>
      </div>

      <div className="mb-6 text-center">
        <div className="text-2xl font-bold text-accent">Catechism Voice</div>
        <div className="mt-1 text-xs text-muted">Westminster Shorter Catechism</div>
      </div>

      <div className={sectionLabel}>HOW YOU ANSWER</div>
      <div className="mb-4 mt-2 flex gap-2">
        {ANSWER_STYLES.map((a) => (
          <button
            key={a.id}
            onClick={() => chooseStyle(a.id)}
            aria-pressed={a.id === answerStyle}
            className={`flex-1 cursor-pointer rounded-xl border-2 p-3 text-center ${
              a.id === answerStyle ? 'border-accent bg-accent-soft' : 'border-line bg-white'
            }`}
          >
            <div className="text-sm font-semibold">{a.label}</div>
            <div className="mt-1 text-[11px] text-muted">{a.description}</div>
          </button>
        ))}
      </div>

      <div className={sectionLabel}>QUESTIONS</div>
      <button
        onClick={onOpenPicker}
        className="my-2 flex w-full cursor-pointer flex-col gap-1 rounded-xl border-2 border-line bg-card px-3.5 py-3 text-left"
      >
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm font-semibold text-ink">{chosenSet.label}</span>
          <span className="shrink-0 text-xs font-semibold text-accent">Change ›</span>
        </div>
        <span className="text-xs text-muted">
          Q{chosenSet.from}–{chosenSet.to} · {setSize} question{setSize === 1 ? '' : 's'} · the whole set each session
        </span>
        {chosenSet.blurb && (
          <span className="mt-0.5 text-xs leading-normal text-muted">{chosenSet.blurb}</span>
        )}
      </button>

      <div className="mt-5">
        <div className="flex items-baseline justify-between">
          <div className={sectionLabel}>PROGRESS</div>
          <button
            onClick={onOpenProgress}
            className="cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-accent"
          >
            All questions ›
          </button>
        </div>
        {progress && <QuestionBar ids={allIds} progress={progress} />}
        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
          {MARK_ORDER.map((m) => (
            <span key={m} className="inline-flex items-center gap-1">
              <span className={`inline-block h-2 w-2 rounded-full ${MARK_STYLE[m].fill}`} />
              {counts[m]} {MARK_LABELS[m].toLowerCase()}
            </span>
          ))}
        </div>
      </div>

      <button
        onClick={() => onBeginSession(feedbackLevel, questionSetId, answerStyle)}
        className="mt-8 w-full cursor-pointer rounded-2xl border-0 bg-accent py-[18px] text-[17px] font-semibold tracking-[0.3px] text-white"
      >
        Begin Session
      </button>
      <div className="mt-3 text-center text-[13px] text-muted">
        {setSize} question{setSize === 1 ? '' : 's'} · ~{estimatedMinutes} minute
        {estimatedMinutes === 1 ? '' : 's'}
      </div>
    </div>
  );
}
