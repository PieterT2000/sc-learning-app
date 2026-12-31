'use client';

import { useCallback, useEffect, useState } from 'react';
import type { NameList } from '@/lib/profileStore';

type Action = 'remove' | 'ban' | 'unban';
const LABEL: Record<Action, string> = { remove: 'Remove', ban: 'Ban', unban: 'Unban' };
const when = (at: string) => new Date(at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** The review page (/admin): every public name, reported ones first, and the people who are banned. */
export function NameReview() {
  const [list, setList] = useState<NameList | null>(null);
  const [tab, setTab] = useState<'public' | 'banned'>('public');
  const [armed, setArmed] = useState(''); // every action needs a second tap
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const call = useCallback(async (body: object, done = '') => {
    setBusy(true);
    setNote('');
    try {
      // Once a sign-in runs out, Access answers with a redirect to its own site.
      const res = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), redirect: 'manual' });
      if (res.type === 'opaqueredirect') setNote('Your sign-in has run out. Reload the page.');
      else if (res.status === 403) setNote('You are not signed in, or Cloudflare Access is not set up (docs/deployment.md).');
      else if (!res.ok) setNote('That didn’t work. Reload the page and try again.');
      else {
        const reply = (await res.json()) as NameList & { done: boolean };
        setList(reply);
        setNote(reply.done ? done : 'That name has changed since this list was loaded, so nothing was done. The list is now up to date.');
      }
    } catch {
      setNote('No connection.');
    }
    setBusy(false);
  }, []);
  useEffect(() => void call({}), [call]);

  const button = (action: Action, p: { publicId: string; name: string }) => {
    const key = `${action}:${p.publicId}`;
    const bad = action === 'ban';
    return (
      <button
        key={action}
        disabled={busy}
        onClick={() => {
          if (armed !== key) return setArmed(key);
          setArmed('');
          void call({ action, publicId: p.publicId, name: p.name }, `${p.name}: ${{ remove: 'removed', ban: 'banned', unban: 'unbanned' }[action]}.`);
        }}
        className={`h-11 flex-1 cursor-pointer rounded-full border-[1.5px] text-[15px] font-medium disabled:opacity-50 ${
          armed === key ? 'border-diff-bad bg-diff-bad text-white' : bad ? 'border-diff-bad bg-white text-diff-bad' : 'border-accent bg-white text-accent'
        }`}
      >
        {armed === key ? 'Tap again' : LABEL[action]}
      </button>
    );
  };

  const reported = list?.names.filter((n) => n.reports).length ?? 0;
  return (
    <>
      <h1 className="text-xl font-semibold text-ink">Names</h1>
      <div role="group" aria-label="List" className="mt-3 flex border-b border-line">
        {(['public', 'banned'] as const).map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              setTab(t);
              setArmed('');
            }}
            className={`-mb-px h-11 flex-1 cursor-pointer border-0 border-b-[2.5px] border-solid bg-transparent text-[15px] ${tab === t ? 'border-ink font-semibold text-ink' : 'border-transparent text-muted'}`}
          >
            {t === 'public' ? `Public ${list?.names.length ?? ''}` : `Banned ${list?.banned.length ?? ''}`}
          </button>
        ))}
      </div>
      <p className="mt-3 text-[13px] text-muted">
        {tab === 'banned'
          ? 'Unban lets someone choose a new username and join again. The old name stays blocked.'
          : `${reported} reported. Remove makes the person choose another name. Ban also stops them having one.`}
      </p>
      <p role="status" className="mt-1 min-h-[22px] text-[15px] text-ink">{note || (!list && busy ? 'Loading…' : '')}</p>
      {list && tab === 'public' &&
        list.names.map((n) => (
          <div key={n.publicId} className="border-b border-line py-3.5">
            <div className="flex justify-between gap-3">
              <b className="break-all font-semibold text-ink">{n.name}</b>
              {n.reports > 0 && <span className="flex-none text-[13px] text-diff-bad">Reported {n.reports === 1 ? 'once' : `${n.reports} times`}</span>}
            </div>
            <p className="text-[13px] text-muted">{when(n.at)}</p>
            <div className="mt-2.5 flex gap-2.5">{[button('remove', n), button('ban', n)]}</div>
          </div>
        ))}
      {list && tab === 'banned' &&
        list.banned.map((b) => (
          <div key={b.publicId} className="border-b border-line py-3.5">
            <b className="break-all font-semibold text-ink">{b.name}</b>
            <p className="text-[13px] text-muted">Banned {when(b.at)}</p>
            <div className="mt-2.5 flex">{button('unban', b)}</div>
          </div>
        ))}
    </>
  );
}
