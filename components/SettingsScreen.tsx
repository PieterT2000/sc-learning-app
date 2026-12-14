'use client';

import { useEffect, useState } from 'react';
import { loadSettings, saveSettings } from '@/lib/progressStore';
import { FEEDBACK_LEVELS, DEFAULT_FEEDBACK_LEVEL, type FeedbackLevel } from '@/lib/feedbackLevels';
import { LISTEN_WAITS, DEFAULT_LISTEN_WAIT, type ListenWait } from '@/lib/handsFreeConfig';
import { canListenForTrigger } from '@/lib/triggerListener';

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const [feedbackLevel, setFeedbackLevel] = useState<FeedbackLevel>(DEFAULT_FEEDBACK_LEVEL);

  const [listenWait, setListenWait] = useState<ListenWait>(DEFAULT_LISTEN_WAIT);

  const [sayDone, setSayDone] = useState(true);
  const [canListen, setCanListen] = useState(true);

  // localStorage is client-only; read after mount to avoid an SSR mismatch.
  useEffect(() => {
    const s = loadSettings();
    setFeedbackLevel(s.feedbackLevel);
    setListenWait(s.listenWait);
    setSayDone(s.sayDone);
    setCanListen(canListenForTrigger());
  }, []);

  const toggleSayDone = () => {
    setSayDone(!sayDone);
    saveSettings({ sayDone: !sayDone });
  };

  const chooseWait = (wait: ListenWait) => {
    setListenWait(wait);
    saveSettings({ listenWait: wait });
  };

  const choose = (level: FeedbackLevel) => {
    setFeedbackLevel(level);
    saveSettings({ feedbackLevel: level });
  };

  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between pb-5 pt-3 text-xs text-muted">
        <button
          onClick={onBack}
          className="cursor-pointer border-0 bg-transparent p-0 text-[13px] text-accent"
        >
          &larr; Home
        </button>
        <span>Settings</span>
      </div>

      <div className="mb-1.5 text-xl font-semibold text-ink">Waiting time</div>
      <p className="mb-4 text-[13px] leading-normal text-muted">
        Hands-free mode only: how long you can be quiet before it stops listening and
        checks your answer. You can finish sooner with &ldquo;I&rsquo;m done&rdquo;.
      </p>

      <div className="mb-3 flex flex-col gap-2">
        {LISTEN_WAITS.map((w) => (
          <button
            key={w.id}
            onClick={() => chooseWait(w.id)}
            aria-pressed={w.id === listenWait}
            className={`flex cursor-pointer flex-col gap-[3px] rounded-xl border-2 px-3.5 py-3 text-left ${
              w.id === listenWait ? 'border-accent bg-accent-soft' : 'border-line bg-white'
            }`}
          >
            <span className="text-sm font-semibold text-ink">{w.label}</span>
            <span className="text-xs text-muted">{w.blurb}</span>
          </button>
        ))}
      </div>

      {canListen ? (
        <>
          <button
            onClick={toggleSayDone}
            role="switch"
            aria-checked={sayDone}
            className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border-2 px-3.5 py-3 text-left ${
              sayDone ? 'border-accent bg-accent-soft' : 'border-line bg-white'
            }`}
          >
            <span className="text-sm font-semibold text-ink">Say &ldquo;I&rsquo;m done&rdquo; to finish</span>
            <span className="text-sm font-semibold text-accent">{sayDone ? 'On' : 'Off'}</span>
          </button>
          <p className="mb-8 mt-2 text-xs leading-normal text-muted">
            Uses your browser&rsquo;s speech recognition to hear those words. In Chrome, that sends
            the audio to Google.
          </p>
        </>
      ) : (
        <p className="mb-8 text-xs leading-normal text-muted">
          This browser can&rsquo;t listen for a spoken &ldquo;I&rsquo;m done&rdquo;, so use the button.
        </p>
      )}

      <div className="mb-1.5 text-xl font-semibold text-ink">Feedback</div>
      <p className="mb-4 text-[13px] leading-normal text-muted">
        How much the app says out loud after each attempt. The
        on-screen result &mdash; verdict and green/red word comparison &mdash; is always
        shown regardless.
      </p>

      <div className="flex flex-col gap-2">
        {FEEDBACK_LEVELS.map((f) => {
          const active = f.id === feedbackLevel;
          return (
            <button
              key={f.id}
              onClick={() => choose(f.id)}
              className={`flex cursor-pointer flex-col gap-[3px] rounded-xl border-2 px-3.5 py-3 text-left ${
                active ? 'border-accent bg-accent-soft' : 'border-line bg-white'
              }`}
            >
              <span className="text-sm font-semibold text-ink">{f.label}</span>
              <span className="text-xs text-muted">{f.blurb}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-xs leading-normal text-[#aaa]">
        Tap &ldquo;Next question&rdquo; while feedback is playing to skip the rest.
      </p>

      <button
        onClick={onBack}
        className="mt-8 w-full cursor-pointer rounded-2xl border-0 bg-accent py-4 text-base font-semibold text-white"
      >
        Done
      </button>
    </div>
  );
}
