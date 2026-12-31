import { useEffect, useState } from 'react';
import { type Board, type BoardRow, type PublicFigures } from '@/lib/leaderboard';
import { hiddenPeople, loadBoard, reportName, setHiddenPeople } from '@/lib/myProfile';
import { duration, plural } from './ProfileTab';
import { PageSheet, textButton, useMyProfile, UsernameSheets } from './Username';

const TOTAL = 107;
const place = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
const month = (joined: string) => new Date(`${joined}-15T12:00:00Z`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

function Figures({ f }: { f: PublicFigures }) {
  const rows: [string, string][] = [
    ...(f.joined ? [['Date joined', month(f.joined)] as [string, string]] : []),
    ['Answers', f.answers.toLocaleString()],
    ['Questions tried', `${f.tried} of ${TOTAL}`],
    ['Questions at Gold', `${f.gold} of ${TOTAL}`],
    ['Gold answers', f.goldAnswers.toLocaleString()],
    ['Daily streak', `${f.streak} ${plural(f.streak, 'day')} · best ${f.bestStreak}`],
    ['Longest Gold run', `${f.goldRun}`],
    ['Time practising', duration(f.minutes * 60_000)],
    ...(f.top ? [['Most practised', `Question ${f.top.id} · ${f.top.times.toLocaleString()} ${plural(f.top.times, 'time')}`] as [string, string]] : []),
  ];
  return (
    <dl className="mt-1">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3 border-b border-[#ececec] py-2.5 text-[15px]">
          <dt className="text-muted">{k}</dt>
          <dd className="text-right font-medium text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Someone else's figures, with Hide and Report. */
function Person({ row, onHide }: { row: BoardRow; onHide: () => void }) {
  const [report, setReport] = useState<'no' | 'sending' | 'sent' | 'failed'>('no');
  const button = 'h-[46px] flex-1 cursor-pointer rounded-[14px] border-[1.5px] bg-white text-[15px] font-medium disabled:cursor-default disabled:opacity-60';
  return (
    <>
      <Figures f={row.figures} />
      <div className="mt-4 flex gap-2.5">
        <button onClick={onHide} className={`${button} border-accent text-accent`}>Hide from me</button>
        <button
          disabled={report === 'sending' || report === 'sent'}
          onClick={async () => {
            setReport('sending');
            setReport((await reportName(row.publicId, row.username)) ? 'sent' : 'failed');
          }}
          className={`${button} border-diff-bad text-diff-bad`}
        >
          {report === 'sent' ? 'Reported' : 'Report name'}
        </button>
      </div>
      <p role="status" className="mt-2 min-h-[20px] text-[13px] text-muted">
        {report === 'sent' ? 'Thank you. We will look at this name.' : report === 'failed' ? 'That could not be sent. Try again later.' : ''}
      </p>
    </>
  );
}

/** This week's top 50, with your own place above it (design/profile/profile.html). */
export function Leaderboard({ onOpenProfile, onOpenSync }: { onOpenProfile: () => void; onOpenSync: () => void }) {
  const me = useMyProfile();
  const [board, setBoard] = useState<Board | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [hidden, setHidden] = useState(hiddenPeople);
  const [person, setPerson] = useState<BoardRow | null>(null);
  const [personOpen, setPersonOpen] = useState(false); // apart from `person`, so the sheet keeps its words as it closes
  const [sheet, setSheet] = useState<'name' | 'join' | null>(null);
  const [tries, setTries] = useState(0);

  // Again once you join, leave or change your name.
  useEffect(() => {
    let stale = false;
    loadBoard().then(
      (b) => !stale && (setBoard(b), setProblem(null)),
      (e: Error) => !stale && setProblem(e.message)
    );
    return () => {
      stale = true;
    };
  }, [me?.public, me?.username, tries]);

  const hide = (ids: string[]) => {
    setHiddenPeople(ids);
    setHidden(ids);
  };
  const mine = board?.me;
  const shown = board?.top.filter((r) => !hidden.includes(r.publicId)) ?? [];
  const hiddenHere = (board?.top.length ?? 0) - shown.length;

  return (
    <div className="pt-4">
      {me?.public && mine ? (
        <div className="mb-3.5 flex items-center justify-between rounded-[14px] border border-line bg-card px-4 py-3.5">
          <div className="min-w-0">
            <p className="text-[22px] font-semibold leading-tight text-ink">{mine.rank ? place(mine.rank) : 'Not placed yet'}</p>
            <p className="truncate text-[13px] text-muted">{me.username}</p>
          </div>
          <div className="text-right">
            <p className="text-[22px] font-semibold leading-tight text-ink">{mine.points}</p>
            <p className="text-[13px] text-muted">{plural(mine.points, 'point')} this week</p>
          </div>
        </div>
      ) : (
        !me?.public && me?.status !== 'banned' && (
          <div className="mb-3.5 rounded-[14px] border border-line bg-card px-4 py-3">
            <p className="text-[13px] text-muted">{me?.username ? 'You are not on the leaderboard.' : 'Add a username to join the leaderboard.'}</p>
            <button onClick={() => setSheet(me?.username ? 'join' : 'name')} className={textButton}>
              {me?.username ? 'Join the leaderboard' : 'Add a username'}
            </button>
          </div>
        )
      )}
      <p className="mb-2.5 text-[13px] leading-snug text-muted">
        Points this week for your best answer to each question: Gold 3, Silver 2, Bronze 1. Starts again on Sunday.
      </p>
      {problem ? (
        <p role="status" className="py-4 text-center text-[15px] text-ink">
          {problem} <button onClick={() => setTries(tries + 1)} className={textButton}>Try again</button>
        </p>
      ) : !board ? (
        <p role="status" className="py-4 text-center text-[15px] text-muted">Loading…</p>
      ) : !board.top.length ? (
        <p className="py-4 text-center text-[15px] text-muted">Nobody has points yet this week.</p>
      ) : (
        <ol className="m-0 list-none p-0">
          {shown.map((r) => {
            const you = r.publicId === mine?.publicId;
            return (
              <li key={r.publicId}>
                <button
                  onClick={() => {
                    if (you) return onOpenProfile();
                    setPerson(r);
                    setPersonOpen(true);
                  }}
                  className={`press-tint flex w-full cursor-pointer items-center gap-3 border-0 border-b border-solid px-2 py-3 text-left text-[15px] tabular-nums text-ink ${
                    you ? 'rounded-[10px] border-transparent bg-accent-soft font-semibold' : 'border-[#ececec] bg-transparent'
                  }`}
                >
                  <span className="w-7 flex-none text-right text-muted">{r.rank}</span>
                  <span className="min-w-0 flex-1 truncate">{r.username}{you && ' (you)'}</span>
                  <span className="font-semibold">{r.points}</span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      {hiddenHere > 0 && (
        <p className="mt-3 text-center text-[13px] text-muted">
          {hiddenHere} hidden. <button onClick={() => hide([])} className={textButton}>Show</button>
        </p>
      )}
      <PageSheet open={personOpen} onClose={() => setPersonOpen(false)} title={person?.username ?? ''}>
        {person && (
          <Person
            key={person.publicId}
            row={person}
            onHide={() => {
              hide([...hidden, person.publicId]);
              setPersonOpen(false);
            }}
          />
        )}
      </PageSheet>
      <UsernameSheets open={sheet} onClose={() => setSheet(null)} onOpenSync={onOpenSync} />
    </div>
  );
}
