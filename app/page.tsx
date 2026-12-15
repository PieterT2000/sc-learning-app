'use client';

import { useState } from 'react';
import { HomeScreen } from '@/components/HomeScreen';
import { HandsFreeMode } from '@/components/HandsFreeMode';
import { SettingsScreen } from '@/components/SettingsScreen';
import { QuestionSetPicker } from '@/components/QuestionSetPicker';
import { ProgressScreen } from '@/components/ProgressScreen';
import { SessionSummary } from '@/components/SessionSummary';
import { primeVoices } from '@/lib/tts';
import {
  getSessionQuestions,
  saveSettings,
  type AnswerStyle,
  type CatechismQuestion,
} from '@/lib/progressStore';
import type { SessionAnswer } from '@/lib/useSessionLog';
import { idsForQuestionSet, questionSetById } from '@/lib/questionSets';
import type { FeedbackLevel } from '@/lib/feedbackLevels';

type View = 'home' | 'session' | 'summary' | 'progress' | 'settings' | 'picker';

export default function Home() {
  const [view, setView] = useState<View>('home');
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionQuestions, setSessionQuestions] = useState<CatechismQuestion[]>([]);
  const [summaryAnswers, setSummaryAnswers] = useState<SessionAnswer[]>([]);
  const [startedAt, setStartedAt] = useState(0);

  // Called from a tap (Begin Session, Practise again): iOS only unlocks audio inside one.
  const startSession = (questions: CatechismQuestion[]) => {
    primeVoices();
    setSessionQuestions(questions);
    setStartedAt(Date.now());
    setView('session');
  };

  // Home's feedback level and answer style are already saved settings, which
  // the session reads for itself.
  const beginSession = (_feedback: FeedbackLevel, questionSetId: string, _style: AnswerStyle) => {
    setSessionTitle(questionSetById(questionSetId).label);
    startSession(getSessionQuestions(idsForQuestionSet(questionSetId)));
  };

  // Every session ends on the review page, even with nothing answered.
  const endSession = (answers: SessionAnswer[]) => {
    setSummaryAnswers(answers);
    setView('summary');
  };

  return (
    <main className="mx-auto min-h-screen max-w-[420px] bg-page px-6 py-10">
      {view === 'home' && (
        <HomeScreen
          onBeginSession={beginSession}
          onOpenSettings={() => setView('settings')}
          onOpenPicker={() => setView('picker')}
          onOpenProgress={() => setView('progress')}
        />
      )}

      {view === 'settings' && <SettingsScreen onBack={() => setView('home')} />}

      {view === 'picker' && <QuestionSetPicker onBack={() => setView('home')} />}

      {view === 'progress' && (
        <ProgressScreen
          onBack={() => setView('home')}
          onPractiseSet={(setId) => {
            saveSettings({ questionSetId: setId });
            setView('home');
          }}
        />
      )}

      {view === 'session' && (
        <HandsFreeMode title={sessionTitle} questions={sessionQuestions} onExit={endSession} />
      )}

      {view === 'summary' && (
        <SessionSummary
          title={sessionTitle}
          questions={sessionQuestions}
          answers={summaryAnswers}
          startedAt={startedAt}
          onPractiseAgain={(ids) => startSession(getSessionQuestions(ids))}
          onDone={() => setView('home')}
        />
      )}
    </main>
  );
}
