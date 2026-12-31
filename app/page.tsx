'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { OfflineBar } from '@/components/OfflineBar';
import { Opening } from '@/components/Opening';
import { Tips } from '@/components/Tips';
import { panesGoing, WindowScreens } from '@/components/WindowScreens';
import { inAndroidApp, openedByJumpIn, releaseMic, updateAndroidWidgets } from '@/lib/androidWidgets';
import { checkOffline } from '@/lib/connection';
import { primeVoices } from '@/lib/tts';
import { askForTilt } from '@/lib/windowGlass';
import { goTo } from '@/lib/pageTransition';
import { isAboutPage, pageInUrl, VIEW_URL, type SettingsPage } from '@/lib/pageUrl';
import { useBackLayer } from '@/lib/useBackLayer';
import { belowBest, getMarkCounts, getSessionQuestions, loadProgress, loadSettings, type CatechismQuestion } from '@/lib/progressStore';
import type { SessionAnswer } from '@/lib/useSessionLog';
import { clearReports } from '@/lib/gradeReport';
import { SYNCED_EVENT, syncNow, syncState } from '@/lib/sync';
import { canShow, homeTip, inWords, loadTips, markKnowsTheApp, offerTip, saveTips, showTour } from '@/lib/tips';
import { recommendJumpIn, type JumpIn } from '@/lib/jumpIn';
import { beginRun, beginSession, endRun, endSession as closeSessionRecord, loadSessions, type RunVia, type SessionOrigin } from '@/lib/sessionStore';

const AboutPage = dynamic(() => import('@/components/AboutPage'), { ssr: false });

type View = 'home' | 'session' | 'summary' | 'progress' | 'settings' | 'picker' | 'catechism';

type Layer = { kind: 'catechism' | 'details'; id: number } | { kind: 'history'; focus?: string };

/** The phone's back gesture closes this layer (lib/useBackLayer.ts). */
function BackLayer({ close, page }: { close: () => void; page: string }) {
  useBackLayer(true, close, true, page);
  return null;
}

export default function Home() {
  const [view, setView] = useState<View>('home');
  // A new user's opening (components/Opening.tsx), marked by the script in app/layout.tsx. Home isn't drawn until it lands there.
  const [opening, setOpening] = useState<'on' | 'landing' | null>(null);
  const wasNew = useRef(false);
  useLayoutEffect(() => {
    const { dataset } = document.documentElement;
    if (dataset.first === undefined) return;
    delete dataset.first;
    wasNew.current = true; // before the effect below asks for the microphone
    setOpening('on');
  }, []);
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
  // The page open in Settings; null for its list.
  const [settingsPage, setSettingsPage] = useState<SettingsPage | null>(null);
  // The question a link opened the app at (/#q1).
  const [linked, setLinked] = useState<number | null>(null);
  const [about, setAbout] = useState(false);
  // Opens the page in the address, over Home. After a reload, first steps back to Home's own history entry,
  // so Back works from there as it did before.
  const opened = useRef(false);
  // Opened by a link to the privacy policy or data deletion, which people may follow from outside the app (Google Play
  // links to them): the microphone isn't asked for, and Settings shows no pop-up.
  const justReading = useRef(false);
  useEffect(() => {
    if (opened.current) return; // React runs effects twice in development
    opened.current = true;
    if (isAboutPage()) return setAbout(true);
    const page = pageInUrl(location.hash);
    justReading.current = page?.kind === 'settings' && (page.page === 'privacy' || page.page === 'delete');
    const openPage = () => {
      if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
      if (page?.kind === 'view') setView(page.view);
      else if (page?.kind === 'settings') {
        setSettingsPage(page.page);
        setView('settings');
      } else if (page?.kind === 'question') {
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
      if (e.state || !(pageInUrl(location.hash) || isAboutPage())) return;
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

  // Checked as the app opens; after that, only as a session starts (components/HandsFreeMode.tsx).
  useEffect(() => void checkOffline(), []);

  // Every permission is asked for up front: the microphone as the app opens (unless answers are
  // typed, the opening asks in its own time, or a link opened a page just to be read), and the phone's motion (for the window's tilt) on the first tap, as an iPhone allows it no sooner.
  const isNew = opening !== null;
  useEffect(() => {
    if (isNew || isAboutPage()) return; // the About page only tells people about the app
    if (loadSettings().answerStyle !== 'type' && !wasNew.current && !justReading.current)
      navigator.mediaDevices
        ?.getUserMedia({ audio: true })
        .then((s) => s.getTracks().forEach((t) => t.stop()))
        .catch(() => {});
    window.addEventListener('pointerup', askForTilt, { once: true });
    return () => window.removeEventListener('pointerup', askForTilt);
  }, [isNew]);

  // Someone who used the app before there were pop-ups is only told what is new to them. Someone who came straight into a
  // session (a home-screen shortcut) hasn't been shown round yet.
  useEffect(() => {
    const { tour, seen } = loadTips();
    if (tour || !(loadSessions().length || Object.keys(loadProgress().questions).length)) return;
    if (seen.start) saveTips({ tour: 'due' });
    else markKnowsTheApp();
  }, []);

  // The pop-ups (lib/tips.ts). On Home: the first day's, or one at most, as they arrive from outside the app or from practising.
  const cameFrom = useRef<View | null>(null);
  const page = layers.length ? null : view;
  useEffect(() => {
    if (opening || !page) return;
    const from = cameFrom.current;
    cameFrom.current = page;
    // Once the page has settled; Home builds or lights up its window first.
    const later = setTimeout(async () => {
      if (page === 'home') {
        const store = loadTips();
        if (store.tour === 'due') return showTour(inAndroidApp());
        if ((from !== null && from !== 'summary') || panesGoing()) return;
        const mic = await navigator.permissions?.query({ name: 'microphone' as PermissionName }).then((p) => p.state, () => 'prompt');
        const found = homeTip({
          progress: loadProgress(),
          sessions: loadSessions(),
          settings: loadSettings(),
          store,
          synced: !!syncState(),
          inBrowser: matchMedia('(display-mode: browser) and (pointer: coarse)').matches && !inAndroidApp() && !(navigator as { standalone?: boolean }).standalone,
          micBlocked: mic === 'denied',
          now: new Date(),
          chance: Math.random(),
        });
        if (found) void offerTip(...found);
      } else if (page === 'settings') {
        if (!justReading.current) void offerTip('feedback');
      }
      else if (page === 'catechism') void offerTip('reference');
      else if (page === 'progress') {
        const { silver } = getMarkCounts(loadProgress());
        if (canShow('best', loadTips()) && belowBest(loadProgress())) void offerTip('best');
        else if (canShow('window', loadTips())) void offerTip('window');
        else if (silver >= 5) void offerTip('medals', { n: inWords(silver) });
      } else if (page === 'picker') {
        const last = loadSessions().slice(-2);
        if (canShow('categories', loadTips())) void offerTip('categories');
        else if (last.length === 2 && last.every((s) => s.from === 'categories' && s.startedAt.slice(0, 10) === last[1].startedAt.slice(0, 10))) void offerTip('together');
      }
    }, page !== 'home' ? 450 : from === null ? 2400 : from === 'summary' ? 1200 : 300);
    return () => clearTimeout(later);
  }, [page, opening]);

  // The phone's back gesture closes the top one of these, instead of leaving the app.
  // Escape leaves a session alone: a stray key press shouldn't end it.
  useBackLayer(view !== 'home', () => (view === 'summary' ? doneReviewing() : backHome()), view !== 'session', view === 'settings' && settingsPage ? `settings-${settingsPage}` : VIEW_URL[view]);
  // A session lasts until the practice screens are left for Home.
  useEffect(() => {
    if (view === 'home') closeSessionRecord();
    if ((view === 'home' && !opening) || view === 'summary') {
      void updateAndroidWidgets();
      void syncNow();
    }
    if (view !== 'session') releaseMic();
  }, [view, opening]);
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

  if (about) return <AboutPage />;
  return (
    // On a wide screen each page lays itself out across this width (two columns, mostly; the window's page has three and fills the screen).
    <main className={`mx-auto min-h-[100dvh] max-w-[420px] bg-page px-6 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-[calc(2.5rem+var(--bar))] ${view === 'progress' ? 'lg:max-w-none lg:px-6 lg:pb-4 lg:pt-4' : 'lg:max-w-[1280px] lg:px-10 lg:pb-10'}`}>
      {opening && (
        <Opening
          onHome={() => setOpening('landing')}
          onDone={(how) => {
            if (how === 'synced') markKnowsTheApp();
            cameFrom.current = 'home'; // no pop-up of its own on top of these
            setOpening(null);
          }}
        />
      )}
      {!opening && view === 'home' && <OfflineBar />}
      {/* One element for both, so the window moves between them instead of being redrawn. */}
      {opening !== 'on' && (view === 'home' || view === 'progress') && (
        <WindowScreens
          mode={view === 'home' ? 'home' : 'window'}
          onOpenWindow={() => setView('progress')}
          onBack={() => setView('home')}
          glint={glint}
          landing={opening === 'landing'}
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
          onOpenSettings={() => goTo(() => {
            setSettingsPage(null);
            setView('settings');
          }, 'forward')}
          onOpenSync={() => goTo(() => {
            setSettingsPage('sync');
            setView('settings');
          }, 'forward')}
          onOpenQuestion={openCatechismAt}
        />
      )}

      {view === 'settings' && SettingsScreen && (
        <SettingsScreen
          page={settingsPage}
          onPage={setSettingsPage}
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
      <Tips />
    </main>
  );
}
