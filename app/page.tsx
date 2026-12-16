'use client';

import { useEffect, useState } from 'react';
import { HandsFreeMode } from '@/components/HandsFreeMode';
import { SettingsScreen } from '@/components/SettingsScreen';
import { QuestionSetPicker } from '@/components/QuestionSetPicker';
import { CatechismScreen } from '@/components/CatechismScreen';
import { WindowScreens } from '@/components/WindowScreens';
import { SessionSummary } from '@/components/SessionSummary';
import { primeVoices } from '@/lib/tts';
import { goTo } from '@/lib/pageTransition';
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
  // Where the Start button folded to, for the session's opening animation.
  const [introFrom, setIntroFrom] = useState<DOMRect | null>(null);
  // From the review page, whose bottom bar matches the session's: it stays put.
  const [keepDock, setKeepDock] = useState(false);
  // Questions just answered, lit up in Home's window on the way back from the review page.
  const [glint, setGlint] = useState<number[] | null>(null);
  // Home reads them on its first frame; after that they're spent.
  useEffect(() => {
    if (glint) setGlint(null);
  }, [glint]);

  // Called from a tap (Start, Practise again): iOS only unlocks audio inside one.
  // Start buttons prime audio themselves in their tap, as they call this after their
  // own animation (lib/startFromButton.ts).
  const startSession = (questions: CatechismQuestion[], from: DOMRect | null = null, fromReview = false) => {
    primeVoices();
    setIntroFrom(from);
    setKeepDock(fromReview);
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

  const backHome = () => goTo(() => setView('home'), 'back');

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
          glint={glint}
          // ponytail: Jump in always runs the first category, God (Q1-12), until it
          // recommends a set.
          onStart={(from) => startSet('c1', from)}
          onStartQuestions={startIds}
          onOpenCategories={() => goTo(() => setView('picker'), 'forward')}
          onOpenCatechism={() => goTo(() => setView('catechism'), 'forward')}
          onOpenSettings={() => goTo(() => setView('settings'), 'forward')}
        />
      )}

      {view === 'settings' && <SettingsScreen onBack={backHome} />}

      {view === 'picker' && (
        <QuestionSetPicker
          onBack={backHome}
          onStart={(ids, title, from) => startIds(title, ids, from)}
        />
      )}

      {view === 'catechism' && (
        <CatechismScreen onBack={backHome} onStart={(id, from) => startIds(`Question ${id}`, [id], from)} />
      )}

      {view === 'session' && (
        <HandsFreeMode title={sessionTitle} questions={sessionQuestions} introFrom={introFrom} keepDock={keepDock} onExit={endSession} />
      )}

      {view === 'summary' && (
        <SessionSummary
          title={sessionTitle}
          questions={sessionQuestions}
          answers={summaryAnswers}
          startedAt={startedAt}
          onPractiseAgain={(ids, from) => startSession(getSessionQuestions(ids), from, true)}
          onDone={() => {
            setGlint(summaryAnswers.map((a) => a.question.id));
            setView('home');
          }}
        />
      )}
    </main>
  );
}
