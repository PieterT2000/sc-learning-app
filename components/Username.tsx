import { useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { validUsername, type Me } from '@/lib/leaderboard';
import { chooseUsername, myProfile, myProfileSnapshot, onMyProfileChange, setOnLeaderboard } from '@/lib/myProfile';
import { SUPPORT_EMAIL } from '@/lib/support';
import { syncState } from '@/lib/sync';
import { Sheet } from './SettingsSheet';

export const bigButton =
  'mt-3 h-[50px] w-full cursor-pointer rounded-[14px] border-[1.5px] border-accent bg-accent text-base font-medium text-white disabled:cursor-default disabled:opacity-50';
export const textButton = 'press-tint cursor-pointer rounded border-0 bg-transparent p-0 py-1 text-sm text-accent underline underline-offset-[3px]';

/** Your username, kept up to date. */
export function useMyProfile(): Me | null {
  useSyncExternalStore(onMyProfileChange, myProfileSnapshot, () => 'null');
  return myProfile();
}

/** A sheet placed against the screen, not the page, which may be scrolled. */
export function PageSheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return (
    <div className={`fixed inset-0 z-30 ${open ? '' : 'pointer-events-none'}`}>
      <Sheet open={open} onClose={onClose} title={title}>
        {children}
      </Sheet>
    </div>
  );
}

/** Choosing a username, or changing it. */
function UsernameForm({ me, onDone }: { me: Me | null; onDone: () => void }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const wait = me?.username ? me.renameFrom : null;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const wrong = await chooseUsername(name);
    setBusy(false);
    setProblem(wrong);
    if (!wrong) onDone();
  };
  if (wait) {
    return (
      <p className="mt-2 text-[15px] text-ink">
        You can change your username once a week. You can next change it on {new Date(wait).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}.
      </p>
    );
  }
  const badLetters = /[^A-Za-z0-9_]/.test(name);
  return (
    <form onSubmit={submit}>
      <label htmlFor="username" className="mt-2 block text-[15px] text-ink">
        3 to 20 letters, numbers or underscores. Please don&rsquo;t use your real name.
      </label>
      <input
        id="username"
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setProblem(null);
        }}
        maxLength={20}
        placeholder="Username"
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        aria-describedby="username-note"
        className="mt-3 block h-[50px] w-full rounded-[14px] border-[1.5px] border-line bg-white px-3.5 text-[17px] text-ink placeholder:text-muted/60"
      />
      <p id="username-note" role="status" className={`mt-1.5 min-h-[20px] text-[13px] ${problem || badLetters ? 'text-diff-bad' : 'text-muted'}`}>
        {problem ?? (badLetters ? 'Use only letters, numbers and underscores.' : me?.username ? 'You can change it once a week.' : '')}
      </p>
      {!syncState() && (
        <p className="mt-1 text-[13px] text-muted">
          This also turns on sync, because your username belongs to your sync code. Nobody else sees it unless you join the leaderboard.
        </p>
      )}
      <button disabled={busy || !validUsername(name) || name === me?.username} className={bigButton}>
        {busy ? 'Saving…' : 'Save username'}
      </button>
    </form>
  );
}

const PROMISES = ['I am 13 or over', 'My username is not my real name, and is not rude or misleading', 'I agree to these details being public'];

/** What becomes public, and agreeing to it. */
function JoinForm({ username, onDone }: { username: string; onDone: () => void }) {
  const [ticked, setTicked] = useState(PROMISES.map(() => false));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const wrong = await setOnLeaderboard(true);
    setBusy(false);
    setProblem(wrong);
    if (!wrong) onDone();
  };
  return (
    <form onSubmit={submit} className="text-[15px] leading-normal text-ink">
      <p className="mt-2">Anyone using the app will be able to see:</p>
      <ul className="my-2 list-disc pl-5">
        <li>your username, {username}</li>
        <li>your points this week</li>
        <li>everything on your Profile tab, with only the month you joined</li>
      </ul>
      <p className="mb-2">This shows strangers that you practise a catechism. You can leave at any time, and your public figures are deleted.</p>
      {PROMISES.map((p, i) => (
        <label key={p} className="flex cursor-pointer gap-2.5 py-2">
          <input
            type="checkbox"
            checked={ticked[i]}
            onChange={(e) => setTicked(ticked.map((t, j) => (i === j ? e.target.checked : t)))}
            className="h-5 w-5 flex-none accent-accent"
          />
          {p}
        </label>
      ))}
      {problem && <p role="status" className="mt-1 text-[13px] text-diff-bad">{problem}</p>}
      <button disabled={busy || !ticked.every(Boolean)} className={bigButton}>
        {busy ? 'Joining…' : 'Join'}
      </button>
    </form>
  );
}

/** The two sheets, for whichever tab opens them. */
export function UsernameSheets({ open, onClose, onJoined }: { open: 'name' | 'join' | null; onClose: () => void; onJoined?: () => void }) {
  const me = useMyProfile();
  return (
    <>
      <PageSheet open={open === 'name'} onClose={onClose} title={me?.username ? 'Change your username' : 'Choose a username'}>
        {open === 'name' && <UsernameForm me={me} onDone={onClose} />}
      </PageSheet>
      <PageSheet open={open === 'join'} onClose={onClose} title="Join the leaderboard">
        {open === 'join' && me?.username && (
          <JoinForm
            username={me.username}
            onDone={() => {
              onClose();
              onJoined?.();
            }}
          />
        )}
      </PageSheet>
    </>
  );
}

/** At the top of Profile: your username, or how to get one. */
export function UsernameRow({ me, onChoose }: { me: Me | null; onChoose: () => void }) {
  if (me?.status) {
    return (
      <div role="status" className="mb-4 rounded-[14px] bg-diff-bad-bg px-4 py-3.5 text-[15px] leading-normal text-ink">
        {me.status === 'banned' ? (
          <>
            You can&rsquo;t have a username or join the leaderboard, because yours broke the rules on names. Your progress is not affected. If you think
            this is a mistake, write to {SUPPORT_EMAIL}.
          </>
        ) : (
          <>
            Your username was removed because it broke the rules on names. Your progress is not affected.
            <button onClick={onChoose} className={`${textButton} mt-1 block`}>Choose another username</button>
          </>
        )}
      </div>
    );
  }
  return (
    <div className="mb-3 flex min-h-[44px] items-center justify-between gap-3">
      {me?.username ? (
        <>
          <p className="min-w-0 truncate text-[22px] font-semibold text-ink">{me.username}</p>
          <button onClick={onChoose} className={textButton}>Change</button>
        </>
      ) : (
        <>
          <p className="text-[13px] text-muted">No username yet</p>
          <button onClick={onChoose} className="press-tint cursor-pointer whitespace-nowrap rounded-full border-[1.5px] border-accent bg-transparent px-4 py-2 text-sm font-medium text-accent">
            Add a username
          </button>
        </>
      )}
    </div>
  );
}
