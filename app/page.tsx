'use client';

import { useState } from 'react';
import { HomeScreen, type StudyMode } from '@/components/HomeScreen';
import { HandsFreeMode } from '@/components/HandsFreeMode';
import { ReviewMode } from '@/components/ReviewMode';
import { SettingsScreen } from '@/components/SettingsScreen';
import { QuestionSetPicker } from '@/components/QuestionSetPicker';
import {
  getSessionQuestions,
  loadSettings,
  type AnswerStyle,
  type CatechismQuestion,
} from '@/lib/progressStore';
import { primeVoices } from '@/lib/tts';
import { DEFAULT_LISTEN_WAIT, type ListenWait } from '@/lib/handsFreeConfig';
import { idsForQuestionSet } from '@/lib/questionSets';
import { DEFAULT_FEEDBACK_LEVEL, type FeedbackLevel } from '@/lib/feedbackLevels';

type View = 'home' | 'hands-free' | 'review' | 'settings' | 'picker';

export default function Home() {
  const [view, setView] = useState<View>('home');
  const [mode, setMode] = useState<StudyMode>('easy');
  const [feedbackLevel, setFeedbackLevel] = useState<FeedbackLevel>(DEFAULT_FEEDBACK_LEVEL);
  const [sessionQuestions, setSessionQuestions] = useState<CatechismQuestion[]>([]);

  const [listenWait, setListenWait] = useState<ListenWait>(DEFAULT_LISTEN_WAIT);

  const beginSession = (
    chosenMode: StudyMode,
    chosenFeedbackLevel: FeedbackLevel,
    chosenQuestionSetId: string,
    answerStyle: AnswerStyle
  ) => {
    setMode(chosenMode);
    setFeedbackLevel(chosenFeedbackLevel);
    setSessionQuestions(getSessionQuestions(idsForQuestionSet(chosenQuestionSetId)));
    setListenWait(loadSettings().listenWait);
    // Speak & edit reads the first question on arrival, so unlock audio while
    // we still have the user's tap.
    if (answerStyle === 'review') primeVoices();
    setView(answerStyle);
  };

  return (
    <main className="mx-auto min-h-screen max-w-[420px] bg-page px-6 py-10">
      {view === 'home' && (
        <HomeScreen
          onBeginSession={beginSession}
          onOpenSettings={() => setView('settings')}
          onOpenPicker={() => setView('picker')}
        />
      )}

      {view === 'settings' && <SettingsScreen onBack={() => setView('home')} />}

      {view === 'picker' && <QuestionSetPicker onBack={() => setView('home')} />}

      {view === 'hands-free' && (
        <HandsFreeMode
          mode={mode}
          feedbackLevel={feedbackLevel}
          listenWait={listenWait}
          questions={sessionQuestions}
          onExit={() => setView('home')}
        />
      )}

      {view === 'review' && (
        <ReviewMode
          mode={mode}
          feedbackLevel={feedbackLevel}
          questions={sessionQuestions}
          onExit={() => setView('home')}
        />
      )}
    </main>
  );
}
