'use client';

import { useState } from 'react';
import { HomeScreen, type StudyMode } from '@/components/HomeScreen';
import { HandsFreeMode } from '@/components/HandsFreeMode';
import { ReviewMode } from '@/components/ReviewMode';
import { SettingsScreen } from '@/components/SettingsScreen';
import { QuestionSetPicker } from '@/components/QuestionSetPicker';
import { ProgressScreen } from '@/components/ProgressScreen';
import { SessionSummary } from '@/components/SessionSummary';
import {
  getSessionQuestions,
  loadSettings,
  saveSettings,
  type AnswerStyle,
  type CatechismQuestion,
} from '@/lib/progressStore';
import type { SessionAnswer } from '@/lib/useSessionLog';
import { primeVoices } from '@/lib/tts';
import { DEFAULT_LISTEN_WAIT, type ListenWait } from '@/lib/handsFreeConfig';
import { idsForQuestionSet } from '@/lib/questionSets';
import { DEFAULT_FEEDBACK_LEVEL, type FeedbackLevel } from '@/lib/feedbackLevels';

type View = 'home' | 'hands-free' | 'review' | 'summary' | 'progress' | 'settings' | 'picker';

export default function Home() {
  const [view, setView] = useState<View>('home');
  const [mode, setMode] = useState<StudyMode>('easy');
  const [answerStyle, setAnswerStyle] = useState<AnswerStyle>('hands-free');
  const [feedbackLevel, setFeedbackLevel] = useState<FeedbackLevel>(DEFAULT_FEEDBACK_LEVEL);
  const [listenWait, setListenWait] = useState<ListenWait>(DEFAULT_LISTEN_WAIT);
  const [sessionQuestions, setSessionQuestions] = useState<CatechismQuestion[]>([]);
  const [summary, setSummary] = useState<{ answers: SessionAnswer[]; completed: boolean }>({
    answers: [],
    completed: false,
  });
  const [progressMode, setProgressMode] = useState<StudyMode>('easy');

  // Must run inside a tap: Speak & edit reads the first question on arrival, so
  // audio has to be unlocked here.
  const startSession = (questions: CatechismQuestion[], style: AnswerStyle) => {
    setSessionQuestions(questions);
    setAnswerStyle(style);
    if (style === 'review') primeVoices();
    setView(style);
  };

  const beginSession = (
    chosenMode: StudyMode,
    chosenFeedbackLevel: FeedbackLevel,
    chosenQuestionSetId: string,
    chosenStyle: AnswerStyle
  ) => {
    setMode(chosenMode);
    setFeedbackLevel(chosenFeedbackLevel);
    setListenWait(loadSettings().listenWait);
    startSession(
      getSessionQuestions(chosenMode, idsForQuestionSet(chosenQuestionSetId)),
      chosenStyle
    );
  };

  // Anything answered gets a review screen; otherwise straight home.
  const endSession = (answers: SessionAnswer[], completed: boolean) => {
    setSummary({ answers, completed });
    setView(answers.length > 0 ? 'summary' : 'home');
  };

  return (
    <main className="mx-auto min-h-screen max-w-[420px] bg-page px-6 py-10">
      {view === 'home' && (
        <HomeScreen
          onBeginSession={beginSession}
          onOpenSettings={() => setView('settings')}
          onOpenPicker={() => setView('picker')}
          onOpenProgress={(m) => {
            setProgressMode(m);
            setView('progress');
          }}
        />
      )}

      {view === 'settings' && <SettingsScreen onBack={() => setView('home')} />}

      {view === 'picker' && <QuestionSetPicker onBack={() => setView('home')} />}

      {view === 'progress' && (
        <ProgressScreen
          initialMode={progressMode}
          onBack={() => setView('home')}
          onPractiseSet={(setId) => {
            saveSettings({ questionSetId: setId });
            setView('home');
          }}
        />
      )}

      {view === 'hands-free' && (
        <HandsFreeMode
          mode={mode}
          feedbackLevel={feedbackLevel}
          listenWait={listenWait}
          questions={sessionQuestions}
          onExit={endSession}
        />
      )}

      {view === 'review' && (
        <ReviewMode
          mode={mode}
          feedbackLevel={feedbackLevel}
          questions={sessionQuestions}
          onExit={endSession}
        />
      )}

      {view === 'summary' && (
        <SessionSummary
          mode={mode}
          answers={summary.answers}
          totalQuestions={sessionQuestions.length}
          completed={summary.completed}
          onPractiseAgain={(ids) => startSession(getSessionQuestions(mode, ids), answerStyle)}
          onDone={() => setView('home')}
        />
      )}
    </main>
  );
}
