'use client';

import { useEffect, useRef, useState } from 'react';
import { OfflineBar } from '@/components/OfflineBar';
import { BUILD_DELAY_MS, BUILD_MS } from '@/components/RoseWindow';
import { WindowScreens } from '@/components/WindowScreens';
import { openedByJumpIn, releaseMic, updateAndroidWidgets } from '@/lib/androidWidgets';
import { checkOffline } from '@/lib/connection';
import { primeVoices } from '@/lib/tts';
import { askForTilt, warmOtherWindow } from '@/lib/windowGlass';
import { goTo } from '@/lib/pageTransition';
import { catechismInUrl, pageInUrl, VIEW_URL } from '@/lib/pageUrl';
import { useBackLayer } from '@/lib/useBackLayer';
import { savedCatechism, setCatechism, type CatechismId } from '@/lib/catechism';
import { getSessionQuestions, loadProgress, loadSettings, type CatechismQuestion } from '@/lib/progressStore';
import type { SessionAnswer } from '@/lib/useSessionLog';
import { clearReports } from '@/lib/gradeReport';
import { SYNCED_EVENT, syncNow } from '@/lib/sync';
import { recommendJumpIn, type JumpIn } from '@/lib/jumpIn';
import { beginRun, beginSession, endRun, endSession as closeSessionRecord, loadSessions, type RunVia, type SessionOrigin } from '@/lib/sessionStore';

type View = 'home' | 'session' | 'summary' | 'progress' | 'settings' | 'picker' | 'catechism';

type Layer = { kind: 'catechism' | 'details'; id: number } | { kind: 'history'; focus?: string };

/** The phone's back gesture closes this layer (lib/useBackLayer.ts). */
function BackLayer({ close, page }: { close: () => void; page: string }) {
  useBackLayer(true, close, true, page);
  return null;
}

/** Left to right, as their Home pages sit. */
const CATECHISMS: { id: CatechismId; name: string }[] = [
  { id: 'larger', name: 'Larger Catechism' },
  { id: 'shorter', name: 'Shorter Catechism' },
];
/** How far a finger must move sideways on Home to switch catechism, in pixels. */
const SWIPE_PX = 24;

export default function Home() {
  const [view, setView] = useState<View>('home');
  // The catechism shown (lib/catechism.ts). The Larger's Home is on the left and the Shorter's on the right.
  const [which, setWhich] = useState<CatechismId>('shorter');
  useEffect(() => {
    // A link says which catechism its page is in.
    const first = pageInUrl(location.hash) ? catechismInUrl(location.hash) : savedCatechism();
    setCatechism(first);
    setWhich(first);
  }, []);
  const switchTo = (id: CatechismId) => {
    if (id === which) return;
    goTo(() => {
      setCatechism(id);
      setWhich(id);
    }, id === 'larger' ? 'to-larger' : 'to-shorter');
  };
  const swipe = useRef<{ x: number; y: number; done: boolean } | null>(null);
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
  // Pages drawn over the view, each over the one before, so Back returns to the page below:
  // the Catechism page at one question, a question's answer history, and session history
  // (`focus` opens one session). Each can open the others.
  const [layers, setLayers] = useState<Layer[]>([]);
  // Areas chosen as Categories opens, from a session's link.
  const [pickerChosen, setPickerChosen] = useState<string[]>([]);
  // The question a link opened the app at (/#q1).
  const [linked, setLinked] = useState<number | null>(null);
  // Opens the page in the address, over Home. After a reload, first steps back to Home's own history entry,
  // so Back works from there as it did before.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return; // React runs effects twice in development
    opened.current = true;
    const page = pageInUrl(location.hash);
    const openPage = () => {
      if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
      if (page?.kind === 'view') setView(page.view);
      else if (page?.kind === 'question') {
        setLinked(page.id);
        setView('catechism');
      } else if (page) setLayers([page]);
    };
    const depth: number = history.state?.backLayer ?? 0;
    if (depth > 0 && history.length > depth) {
      addEventListener('popstate', openPage, { once: true });
      history.go(-depth);
    } else openPage();
  }, []);
  // A page's address typed or pasted while the app is open (an entry the app didn't make) starts it afresh there.
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      if (e.state || !pageInUrl(location.hash)) return;
      e.stopImmediatePropagation();
      location.reload();
    };
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);
  // The other screens, fetched once Home is drawn; a screen opened before they arrive shows when they do.
  const [screens, setScreens] = useState<typeof import('@/components/screens') | null>(null);
  // A failed fetch (a dropped connection) tries again, so the other screens don't stay dead until a reload.
  // After a few failures while online the file has likely gone in a new deploy: reload once to get the new one.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    const load = (tries: number) =>
      import('@/components/screens').then((m) => {
        sessionStorage.removeItem('screens-reloaded');
        setScreens(m);
      }, (err) => {
        if (cancelled) return;
        console.error('Could not load the screens, trying again:', err);
        if (tries >= 3 && navigator.onLine && !sessionStorage.getItem('screens-reloaded')) {
          sessionStorage.setItem('screens-reloaded', '1');
          location.reload();
          return;
        }
        timer = setTimeout(() => load(tries + 1), Math.min(1000 * 2 ** tries, 30_000));
      });
    load(0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  // Once the window has built itself, so the two don't compete.
  useEffect(() => {
    let stop = () => {};
    const timer = setTimeout(() => (stop = warmOtherWindow()), BUILD_DELAY_MS + BUILD_MS + 300);
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, []);

  // Checked as the app opens; after that, only as a session starts (components/HandsFreeMode.tsx).
  useEffect(() => void checkOffline(), []);

  // Every permission is asked for up front: the microphone as the app opens (unless answers are
  // typed), and the phone's motion (for the window's tilt) on the first tap, as an iPhone allows it no sooner.
  useEffect(() => {
    if (loadSettings().answerStyle !== 'type')
      navigator.mediaDevices
        ?.getUserMedia({ audio: true })
        .then((s) => s.getTracks().forEach((t) => t.stop()))
        .catch(() => {});
    window.addEventListener('pointerup', askForTilt, { once: true });
    return () => window.removeEventListener('pointerup', askForTilt);
  }, []);

  // The phone's back gesture closes the top one of these, instead of leaving the app.
  // Escape leaves a session alone: a stray key press shouldn't end it.
  useBackLayer(view !== 'home', () => (view === 'summary' ? doneReviewing() : backHome()), view !== 'session', VIEW_URL[view]);
  // A session lasts until the practice screens are left for Home.
  useEffect(() => {
    if (view === 'home') closeSessionRecord();
    if (view === 'home' || view === 'summary') void syncNow();
    if (view !== 'session') releaseMic();
  }, [view]);
  useEffect(() => {
    if (view === 'home' || view === 'summary') void updateAndroidWidgets();
  }, [view, which]);
  // The installed app is often still open from last time, so coming back to it counts as opening it.
  useEffect(() => {
    const onShow = () => document.visibilityState === 'visible' && void syncNow();
    const onSynced = () => void updateAndroidWidgets();
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener(SYNCED_EVENT, onSynced);
    return () => {
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener(SYNCED_EVENT, onSynced);
    };
  }, []);

  // Called from a tap (Start, Practise again): iOS only unlocks audio inside one.
  // Start buttons prime audio themselves in their tap, as they call this after their
  // own animation (lib/startFromButton.ts).
  const startSession = (questions: CatechismQuestion[], from: DOMRect | null = null, fromReview = false) => {
    primeVoices();
    clearReports(); // flags are for one session: none left by a reload or a closed tab carries in
    setIntroFrom(from);
    setKeepDock(fromReview);
    setSessionQuestions(questions);
    setStartedAt(Date.now());
    setView('session');
  };

  const startIds = (origin: SessionOrigin, title: string, ids: number[], from?: DOMRect, rerunOf?: string, inOrder = false) => {
    const questions = getSessionQuestions(ids, inOrder);
    beginSession(origin, title, questions.map((q) => q.id), rerunOf);
    setEarlier([]);
    setSessionTitle(title);
    startSession(questions, from);
  };

  // Jump in runs what it recommended (lib/jumpIn.ts), worked out afresh if the button had none yet.
  const jumpIn = (jump: JumpIn | null, from?: DOMRect) => {
    const { title, ids } = jump ?? recommendJumpIn(loadProgress(), loadSessions());
    startIds('jump-in', title, ids, from, undefined, true);
  };

  // Opened by the Android app's Jump in widget: start at once, unless Home has been left meanwhile.
  const atHome = useRef(true);
  atHome.current = view === 'home' && !layers.length;
  useEffect(() => {
    void openedByJumpIn().then((yes) => {
      if (!yes) return;
      if (atHome.current) jumpIn(null);
      else releaseMic();
    });
    // Only as the app opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const backHome = () => goTo(() => setView('home'), 'back');
  // Layers slide in over the page below, and out again.
  const push = (layer: Layer) => goTo(() => setLayers((l) => [...l, layer]), 'forward');
  const pop = () => goTo(() => setLayers((l) => l.slice(0, -1)), 'back');
  const openCatechismAt = (id: number) => push({ kind: 'catechism', id });
  const openDetails = (id: number) => push({ kind: 'details', id });
  const openHistory = (focus?: string) => push({ kind: 'history', focus });

  // Every session ends on the review page, even with nothing answered.
  const answeredIds = () => [...earlier, ...summaryAnswers.map((a) => a.question.id)];
  // Retry and Next on the review page carry on the same session.
  const continueSession = (via: RunVia, title: string, ids: number[], from: DOMRect) => {
    const questions = getSessionQuestions(ids);
    beginRun(via, title, questions.map((q) => q.id));
    setEarlier(answeredIds());
    startSession(questions, from, true);
  };

  // Home lights up the panes of everything answered since it was last shown.
  const doneReviewing = () => {
    clearReports(); // the review page was the place to send them
    setGlint([...new Set(answeredIds())]);
    setEarlier([]);
    setView('home');
  };

  const endSession = (answers: SessionAnswer[], completed = false) => {
    endRun(completed);
    setSummaryAnswers(answers);
    setCompleted(completed);
    setView('summary');
  };

  const { HandsFreeMode, SettingsScreen, QuestionSetPicker, CatechismScreen, SessionSummary, QuestionDetails, SessionHistory } = screens ?? {};

  return (
    // On a wide screen each page lays itself out across this width (two columns, mostly; the window's page has three and fills the screen).
    <main
      onPointerDown={(e) => {
        swipe.current = view === 'home' && e.isPrimary ? { x: e.clientX, y: e.clientY, done: false } : null;
      }}
      // Switches as soon as the finger has gone far enough, without waiting for it to lift.
      onPointerMove={(e) => {
        const s = swipe.current;
        if (!s || s.done || !e.isPrimary || !e.buttons) return;
        const dx = e.clientX - s.x, dy = e.clientY - s.y;
        if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
        s.done = true;
        switchTo(dx < 0 ? 'shorter' : 'larger');
      }}
      onPointerUp={() => setTimeout(() => (swipe.current = null))} // after the click that follows, if any
      // The click that ends a swipe mustn't also open the window or a link under the finger.
      onClickCapture={(e) => {
        if (swipe.current?.done) e.stopPropagation();
        swipe.current = null;
      }}
      className={`mx-auto min-h-[100dvh] max-w-[420px] bg-page px-6 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-[calc(2.5rem+var(--bar))] ${view === 'progress' ? 'lg:max-w-none lg:px-6 lg:pb-4 lg:pt-4' : 'lg:max-w-[1280px] lg:px-10 lg:pb-10'}`}>
      {view === 'home' && <OfflineBar />}
      {/* One element for both, so the window moves between them instead of being redrawn. */}
      {(view === 'home' || view === 'progress') && (
        <WindowScreens
          key={which}
          mode={view === 'home' ? 'home' : 'window'}
          onOpenWindow={() => setView('progress')}
          onBack={() => setView('home')}
          glint={glint}
          onStart={jumpIn}
          onStartQuestions={(title, ids, from) => startIds('window', title, ids, from)}
          onOpenCategories={() => goTo(() => {
            setPickerChosen([]);
            setView('picker');
          }, 'forward')}
          onOpenCatechism={() => goTo(() => {
            setLinked(null);
            setView('catechism');
          }, 'forward')}
          onOpenSettings={() => goTo(() => setView('settings'), 'forward')}
          onOpenQuestion={openCatechismAt}
        />
      )}

      {/* Which catechism Home shows, and a way to switch without swiping. */}
      {view === 'home' && (
        <nav aria-label="Catechism" className="fixed inset-x-0 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-20 flex justify-center gap-1">
          {CATECHISMS.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-label={c.name}
              aria-current={c.id === which ? 'page' : undefined}
              onClick={() => switchTo(c.id)}
              className="flex h-6 w-6 cursor-pointer items-center justify-center border-0 bg-transparent p-0"
            >
              <span data-home={c.id === which ? 'dot' : undefined} className={`h-2 w-2 rounded-full ${c.id === which ? 'bg-accent' : 'bg-line'}`} />
            </button>
          ))}
        </nav>
      )}

      {view === 'settings' && SettingsScreen && (
        <SettingsScreen
          onBack={backHome}
          onOpenHistory={() => openHistory()}
        />
      )}

      {view === 'picker' && QuestionSetPicker && (
        <QuestionSetPicker
          key={pickerChosen.join()}
          chooseFirst={pickerChosen}
          onBack={backHome}
          onStart={(ids, title, from) => startIds('categories', title, ids, from)}
          onOpenQuestion={openCatechismAt}
        />
      )}

      {view === 'catechism' && CatechismScreen && (
        <CatechismScreen
          startAt={linked}
          onBack={backHome}
          onStart={(id, from) => startIds('catechism', `Question ${id}`, [id], from)}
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
          onPractiseAgain={(ids, from, via) => continueSession(via, sessionTitle, ids, from)}
          onNext={(title, ids, from) => {
            setSessionTitle(title);
            continueSession('next', title, ids, from);
          }}
          onDone={doneReviewing}
        />
      )}
      {layers.map((layer, i) => (
        <div key={i} className="relative z-40">
          {/* The Catechism page has its own, as its address follows the open question. */}
          {layer.kind !== 'catechism' && <BackLayer close={pop} page={layer.kind === 'details' ? `q${layer.id}-history` : 'history'} />}
          {layer.kind === 'catechism' && CatechismScreen && (
            <CatechismScreen
              openAt={layer.id}
              onBack={pop}
              onStart={(id, from) => {
                setLayers([]);
                startIds('catechism', `Question ${id}`, [id], from);
              }}
              onOpenDetails={openDetails}
            />
          )}
          {layer.kind === 'details' && QuestionDetails && <QuestionDetails
              id={layer.id}
              onBack={pop}
              onOpenSession={openHistory}
              onStart={(id) => {
                setLayers([]);
                startIds('catechism', `Question ${id}`, [id]);
              }}
            />}
          {layer.kind === 'history' && SessionHistory && (
            <SessionHistory
              focus={layer.focus}
              onBack={pop}
              onOpenSets={(ids) =>
                goTo(() => {
                  setLayers([]);
                  setPickerChosen(ids);
                  setView('picker');
                }, 'forward')
              }
              onOpenQuestion={openCatechismAt}
              onRerun={(s) => {
                setLayers([]);
                startIds('rerun', s.runs[0].title, s.runs[0].ids, undefined, s.id);
              }}
            />
          )}
        </div>
      ))}
    </main>
  );
}
