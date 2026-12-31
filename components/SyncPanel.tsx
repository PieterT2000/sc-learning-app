'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { myProfile } from '@/lib/myProfile';
import { deleteSyncedCopy, joinSync, onSyncChange, showCode, syncEnded, syncNow, syncSnapshot, syncState, turnOffSync, turnOnSync } from '@/lib/sync';
import { Tap } from './Tap';

const button = 'mt-3 h-[50px] w-full cursor-pointer rounded-[14px] border-[1.5px] text-base font-medium disabled:cursor-default disabled:opacity-60 lg:max-w-[320px]';
const when = (at: string) => new Date(at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Settings > Sync across devices (lib/sync.ts). `shown` is false while it's out of sight. */
export function SyncPanel({ shown }: { shown: boolean }) {
  // Drawn again whenever sync's state changes.
  useSyncExternalStore(onSyncChange, syncSnapshot, () => '');
  const state = syncState();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [copied, setCopied] = useState(false);
  const [armed, setArmed] = useState(false); // Delete needs a second tap
  const codeRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (shown) void syncNow();
    else {
      setArmed(false);
      setCopied(false);
      setProblem(null);
    }
  }, [shown]);

  const run = async (action: () => Promise<string | null>) => {
    setBusy(true);
    setProblem(null);
    const wrong = await action();
    setProblem(wrong);
    if (!wrong) setTyped('');
    setBusy(false);
  };
  const join = (e: FormEvent) => {
    e.preventDefault();
    void run(() => joinSync(typed));
  };
  const copy = (code: string) =>
    navigator.clipboard.writeText(code).then(
      () => setCopied(true),
      // Not allowed to copy: select it, to copy by hand.
      () => codeRef.current && getSelection()?.selectAllChildren(codeRef.current)
    );

  if (state?.deleting) {
    return (
      <p role="status" className="mt-3 text-[15px] text-ink">
        {state.error ? 'The synced copy will be deleted next time you are online.' : 'Deleting the synced copy…'} Your progress on this device is kept.
      </p>
    );
  }

  if (state) {
    const code = showCode(state.code);
    return (
      <>
        <p className="mt-3 text-[15px] text-ink">Sync is on. Enter this code on your other devices, in the app&rsquo;s Settings.</p>
        <p ref={codeRef} className="mt-3 select-all rounded-xl bg-card p-3 text-center font-mono text-[19px] font-semibold tracking-wide text-ink lg:max-w-[320px]">
          {code}
        </p>
        <div className="flex gap-3 lg:max-w-[320px]">
          <button onClick={() => copy(code)} className={`${button} border-accent bg-accent text-white`}>
            {copied ? 'Copied' : 'Copy'}
          </button>
          {typeof navigator.share === 'function' && (
            <button onClick={() => navigator.share({ text: code }).catch(() => {})} className={`${button} border-accent bg-white text-accent`}>
              Share
            </button>
          )}
        </div>
        <p className="mt-3 text-[13px] text-muted">
          Keep this code. Without it, or a device already using it, we can&rsquo;t get your progress back. Anyone with it can see and change your progress.
        </p>
        <p role="status" className={`mt-3 text-[15px] ${state.error ? 'text-diff-bad' : 'text-ink'}`}>
          {state.error ?? (state.lastAt ? `Last synced ${when(state.lastAt)}.` : 'Syncing…')}
        </p>
        <div className="mt-4 border-t border-line pt-1">
          <button onClick={turnOffSync} className={`${button} block border-accent bg-white text-accent`}>
            Turn off on this device
          </button>
          <button
            onClick={() => (armed ? void deleteSyncedCopy() : setArmed(true))}
            className={`${button} block border-diff-bad ${armed ? 'bg-diff-bad text-white' : 'bg-white text-diff-bad'}`}
          >
            {armed ? <><Tap /> again to delete it</> : 'Delete synced copy'}
          </button>
          <p className="mt-2 text-[13px] text-muted">Deleting it turns sync off everywhere. Each device keeps its own progress.{myProfile()?.username && ' It also deletes your username and anything on the leaderboard. Turning sync off on this device keeps them.'}</p>
        </div>
      </>
    );
  }

  return (
    <>
      {syncEnded() && (
        <p role="status" className="mt-3 rounded-xl bg-card p-3 text-[15px] text-ink">
          Sync was turned off because the synced copy was deleted on another device. Your progress on this device is kept.
        </p>
      )}
      <p className="mt-3 text-[15px] text-ink">
        Keep your window and session history the same on your phone, tablet and computer. There is no account: you get a code to enter on each one.
      </p>
      <button disabled={busy} onClick={() => run(() => turnOnSync())} className={`${button} border-accent bg-accent text-white`}>
        Turn on sync
      </button>
      <form onSubmit={join} className="mt-5 border-t border-line pt-3">
        <label htmlFor="sync-code" className="text-[15px] text-ink">
          Already have a code from another device?
        </label>
        <input
          id="sync-code"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="XXXX-XXXX-XXXX-XXXX"
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          className="mt-2 block h-[50px] w-full rounded-[14px] border-[1.5px] border-line bg-white px-3 text-center font-mono text-[17px] uppercase text-ink placeholder:text-muted/60 lg:max-w-[320px]"
        />
        <button disabled={busy || !typed.trim()} className={`${button} border-accent bg-white text-accent`}>
          Use this code
        </button>
      </form>
      {(problem || busy) && (
        <p role="status" className={`mt-3 text-[15px] ${problem ? 'text-diff-bad' : 'text-ink'}`}>
          {problem ?? 'Syncing…'}
        </p>
      )}
    </>
  );
}
