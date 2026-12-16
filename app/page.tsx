'use client';

import { useState } from 'react';
import { HandsFreeMode } from '@/components/HandsFreeMode';
import { SettingsScreen } from '@/components/SettingsScreen';
import { QuestionSetPicker } from '@/components/QuestionSetPicker';
import { CatechismScreen } from '@/components/CatechismScreen';
import { WindowScreens } from '@/components/WindowScreens';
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
  // Where Jump in's button ended up, for the session's opening animation.
  const [introFrom, setIntroFrom] = useState<DOMRect | null>(null);

  // Called from a tap (Start, Practise again): iOS only unlocks audio inside one.
  // Jump in primes audio itself in its tap, as it calls this after its own animation.
  const startSession = (questions: CatechismQuestion[], from: DOMRect | null = null) => {
    primeVoices();
    setIntroFrom(from);
    setSessionQuestions(questions);
    setStartedAt(Date.now());
    setView('session');
  };

  const startIds = (title: string, ids: number[], from?: DOMRect) => {
    setSessionTitle(title);
    startSession(getSessionQuestions(ids), from);
  };

  const startSet = (setId: string, from?: DOMRect) =>
    startIds(questionSetById(setId).label, idsForQuestionSet(setId), from);

  // Every session ends on the review page, even with nothing answered.
  const endSession = (answers: SessionAnswer[]) => {
    setSummaryAnswers(answers);
    setView('summary');
  };

  return (
    <main className="mx-auto min-h-[100dvh] max-w-[420px] bg-page px-6 py-10">
      {/* One element for both, so the window moves between them instead of being redrawn. */}
      {(view === 'home' || view === 'progress') && (
        <WindowScreens
          mode={view === 'home' ? 'home' : 'window'}
          onOpenWindow={() => setView('progress')}
          onBack={() => setView('home')}
          // ponytail: Jump in always runs the first category, God (Q1-12), until it
          // recommends a set.
          onStart={(from) => startSet('c1', from)}
          onStartQuestions={(title, ids) => startIds(title, ids)}
          onOpenCategories={() => setView('picker')}
          onOpenCatechism={() => setView('catechism')}
          onOpenSettings={() => setView('settings')}
        />
      )}

      {view === 'settings' && <SettingsScreen onBack={() => setView('home')} />}

      {view === 'picker' && (
        <QuestionSetPicker
          onBack={() => setView('home')}
          onStart={(ids, title) => startIds(title, ids)}
        />
      )}

      {view === 'catechism' && (
        <CatechismScreen onBack={() => setView('home')} onStart={(id) => startIds(`Question ${id}`, [id])} />
      )}

      {view === 'session' && (
        <HandsFreeMode title={sessionTitle} questions={sessionQuestions} introFrom={introFrom} onExit={endSession} />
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
