'use client';

import { useState } from 'react';
import { HandsFreeMode } from '@/components/HandsFreeMode';
import { SettingsScreen } from '@/components/SettingsScreen';
import { QuestionSetPicker } from '@/components/QuestionSetPicker';
import { CatechismScreen } from '@/components/CatechismScreen';
import { WindowScreens } from '@/components/WindowScreens';
import { SessionSummary } from '@/components/SessionSummary';
import { QuestionDetails } from '@/components/QuestionDetails';
import { primeVoices } from '@/lib/tts';
import { useBackLayer } from '@/lib/useBackLayer';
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
  // A question's answer history, drawn over the Catechism page.
  const [detailsId, setDetailsId] = useState<number | null>(null);
  // The Catechism page opened at a question from the window's page, drawn over it so Back returns there.
  const [catechismAt, setCatechismAt] = useState<number | null>(null);

  // The phone's back gesture closes the top one of these, instead of leaving the app.
  useBackLayer(view !== 'home', () => setView('home'));
  useBackLayer(catechismAt !== null, () => setCatechismAt(null));
  useBackLayer(detailsId !== null, () => setDetailsId(null));

  // Called from a tap (Start, Practise again): iOS only unlocks audio inside one.
  const startSession = (questions: CatechismQuestion[]) => {
    primeVoices();
    setSessionQuestions(questions);
    setStartedAt(Date.now());
    setView('session');
  };

  const startIds = (title: string, ids: number[]) => {
    setSessionTitle(title);
    startSession(getSessionQuestions(ids));
  };

  const startSet = (setId: string) => startIds(questionSetById(setId).label, idsForQuestionSet(setId));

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
          onStart={() => startSet('c1')}
          onStartQuestions={startIds}
          onOpenCategories={() => setView('picker')}
          onOpenCatechism={() => setView('catechism')}
          onOpenSettings={() => setView('settings')}
          onOpenQuestion={setCatechismAt}
        />
      )}

      {view === 'settings' && <SettingsScreen onBack={() => setView('home')} />}

      {view === 'picker' && (
        <QuestionSetPicker
          onBack={() => setView('home')}
          onStart={(ids, title) => startIds(title, ids)}
          onOpenQuestion={setCatechismAt}
        />
      )}

      {view === 'catechism' && (
        <CatechismScreen
          onBack={() => setView('home')}
          onStart={(id) => startIds(`Question ${id}`, [id])}
          onOpenDetails={setDetailsId}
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
      {catechismAt !== null && (
        <div className="relative z-40">
          <CatechismScreen
            openAt={catechismAt}
            onBack={() => setCatechismAt(null)}
            onStart={(id) => {
              setCatechismAt(null);
              startIds(`Question ${id}`, [id]);
            }}
            onOpenDetails={setDetailsId}
          />
        </div>
      )}

      {detailsId !== null && <QuestionDetails id={detailsId} onBack={() => setDetailsId(null)} />}
    </main>
  );
}
