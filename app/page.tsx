'use client';

import { useState } from 'react';
import { HomeScreen } from '@/components/HomeScreen';
import { HandsFreeMode } from '@/components/HandsFreeMode';
import { SettingsScreen } from '@/components/SettingsScreen';
import { QuestionSetPicker } from '@/components/QuestionSetPicker';
import { CatechismScreen } from '@/components/CatechismScreen';
import { ProgressScreen } from '@/components/ProgressScreen';
import { SessionSummary } from '@/components/SessionSummary';
import { primeVoices } from '@/lib/tts';
import { getSessionQuestions, type CatechismQuestion } from '@/lib/progressStore';
import type { SessionAnswer } from '@/lib/useSessionLog';
import { idsForQuestionSet, questionSetById } from '@/lib/questionSets';

type View = 'home' | 'session' | 'summary' | 'progress' | 'settings' | 'picker' | 'catechism';

export default function Home() {
  const [view, setView] = useState<View>('home');
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionQuestions, setSessionQuestions] = useState<CatechismQuestion[]>([]);
  const [summaryAnswers, setSummaryAnswers] = useState<SessionAnswer[]>([]);
  const [startedAt, setStartedAt] = useState(0);

  // Called from a tap (Start, Practise again): iOS only unlocks audio inside one.
  const startSession = (questions: CatechismQuestion[]) => {
    primeVoices();
    setSessionQuestions(questions);
    setStartedAt(Date.now());
    setView('session');
  };

  const startSet = (setId: string) => {
    setSessionTitle(questionSetById(setId).label);
    startSession(getSessionQuestions(idsForQuestionSet(setId)));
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
          // ponytail: Start always runs the first category, God (Q1-12), until it
          // recommends a set.
          onStart={() => startSet('c1')}
          onOpenWindow={() => setView('progress')}
          onOpenCategories={() => setView('picker')}
          onOpenCatechism={() => setView('catechism')}
          onOpenSettings={() => setView('settings')}
        />
      )}

      {view === 'settings' && <SettingsScreen onBack={() => setView('home')} />}

      {view === 'picker' && (
        <QuestionSetPicker
          onBack={() => setView('home')}
          onStart={(ids, title) => {
            setSessionTitle(title);
            startSession(getSessionQuestions(ids));
          }}
        />
      )}

      {view === 'catechism' && (
        <CatechismScreen
          onBack={() => setView('home')}
          onStart={(id) => {
            setSessionTitle(`Question ${id}`);
            startSession(getSessionQuestions([id]));
          }}
        />
      )}

      {view === 'progress' && (
        <ProgressScreen
          onBack={() => setView('home')}
          onPractiseSet={startSet}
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
