'use client';

import { useEffect, useState } from 'react';
import { WindowScreens } from '@/components/WindowScreens';
import { primeVoices } from '@/lib/tts';
import { askForTilt } from '@/lib/windowGlass';
import { goTo } from '@/lib/pageTransition';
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
  const [completed, setCompleted] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  // Where the Start button folded to, for the session's opening animation.
  const [introFrom, setIntroFrom] = useState<DOMRect | null>(null);
  // From the review page, whose bottom bar matches the session's: it stays put.
  const [keepDock, setKeepDock] = useState(false);
  // Questions just answered, lit up in Home's window on the way back from the review page.
  const [glint, setGlint] = useState<number[] | null>(null);
  // Questions answered in earlier sessions chained from the review page (Next, Practise again),
  // so Home lights up all of them, not only the last session's.
  const [earlier, setEarlier] = useState<number[]>([]);
  // Home reads them on its first frame; after that they're spent.
  useEffect(() => {
    if (glint) setGlint(null);
  }, [glint]);
  // A question's answer history, drawn over the Catechism page.
  const [detailsId, setDetailsId] = useState<number | null>(null);
  // The Catechism page opened at a question from the window's page, drawn over it so Back returns there.
  const [catechismAt, setCatechismAt] = useState<number | null>(null);
  // The other screens, fetched once Home is drawn; a screen opened before they arrive shows when they do.
  const [screens, setScreens] = useState<typeof import('@/components/screens') | null>(null);
  useEffect(() => {
    import('@/components/screens').then(setScreens);
  }, []);

  // Every permission is asked for up front: the microphone as the app opens, and the phone's
  // motion (for the window's tilt) on the first tap, as an iPhone allows it no sooner.
  useEffect(() => {
    navigator.mediaDevices
      ?.getUserMedia({ audio: true })
      .then((s) => s.getTracks().forEach((t) => t.stop()))
      .catch(() => {});
    window.addEventListener('pointerup', askForTilt, { once: true });
    return () => window.removeEventListener('pointerup', askForTilt);
  }, []);

  // The phone's back gesture closes the top one of these, instead of leaving the app.
  useBackLayer(view !== 'home', () => backHome());
  useBackLayer(catechismAt !== null, () => closeCatechismAt());
  useBackLayer(detailsId !== null, () => closeDetails());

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
    setEarlier([]);
    setSessionTitle(title);
    startSession(getSessionQuestions(ids), from);
  };

  const startSet = (setId: string, from?: DOMRect) =>
    startIds(questionSetById(setId).label, idsForQuestionSet(setId), from);

  const backHome = () => goTo(() => setView('home'), 'back');
  // A single question's Catechism page, and its answer history, slide in over the page below.
  const openCatechismAt = (id: number) => goTo(() => setCatechismAt(id), 'forward');
  const closeCatechismAt = () => goTo(() => setCatechismAt(null), 'back');
  const openDetails = (id: number) => goTo(() => setDetailsId(id), 'forward');
  const closeDetails = () => goTo(() => setDetailsId(null), 'back');

  // Every session ends on the review page, even with nothing answered.
  const answeredIds = () => [...earlier, ...summaryAnswers.map((a) => a.question.id)];
  const continueSession = (ids: number[], from: DOMRect) => {
    setEarlier(answeredIds());
    startSession(getSessionQuestions(ids), from, true);
  };

  const endSession = (answers: SessionAnswer[], completed = false) => {
    setSummaryAnswers(answers);
    setCompleted(completed);
    setView('summary');
  };

  const { HandsFreeMode, SettingsScreen, QuestionSetPicker, CatechismScreen, SessionSummary, QuestionDetails } = screens ?? {};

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
          onOpenQuestion={openCatechismAt}
        />
      )}

      {view === 'settings' && SettingsScreen && <SettingsScreen onBack={backHome} />}

      {view === 'picker' && QuestionSetPicker && (
        <QuestionSetPicker
          onBack={backHome}
          onStart={(ids, title, from) => startIds(title, ids, from)}
          onOpenQuestion={openCatechismAt}
        />
      )}

      {view === 'catechism' && CatechismScreen && (
        <CatechismScreen
          onBack={backHome}
          onStart={(id, from) => startIds(`Question ${id}`, [id], from)}
          onOpenDetails={openDetails}
        />
      )}

      {view === 'session' && HandsFreeMode && (
        <HandsFreeMode title={sessionTitle} questions={sessionQuestions} introFrom={introFrom} keepDock={keepDock} onExit={endSession} />
      )}

      {view === 'summary' && SessionSummary && (
        <SessionSummary
          title={sessionTitle}
          questions={sessionQuestions}
          answers={summaryAnswers}
          startedAt={startedAt}
          completed={completed}
          onPractiseAgain={continueSession}
          onNext={(title, ids, from) => {
            setSessionTitle(title);
            continueSession(ids, from);
          }}
          onDone={() => {
            setGlint([...new Set(answeredIds())]);
            setEarlier([]);
            setView('home');
          }}
        />
      )}
      {catechismAt !== null && CatechismScreen && (
        <div className="relative z-40">
          <CatechismScreen
            openAt={catechismAt}
            onBack={closeCatechismAt}
            onStart={(id, from) => {
              setCatechismAt(null);
              startIds(`Question ${id}`, [id], from);
            }}
            onOpenDetails={openDetails}
          />
        </div>
      )}

      {detailsId !== null && QuestionDetails && <QuestionDetails id={detailsId} onBack={closeDetails} />}
    </main>
  );
}
