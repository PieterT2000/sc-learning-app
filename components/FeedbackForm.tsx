'use client';

import { useState, type FormEvent } from 'react';
import { MAX_FEEDBACK, sendFeedback } from '@/lib/feedback';

/** Settings > Give feedback: a text box and Send. */
export function FeedbackForm() {
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || state === 'sending') return;
    setState('sending');
    const ok = await sendFeedback(text);
    setState(ok ? 'sent' : 'failed');
    if (ok) setText('');
  };
  return (
    <form onSubmit={(e) => void send(e)} className="mt-2">
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setState('idle');
        }}
        maxLength={MAX_FEEDBACK}
        placeholder="What do you like? What could be better?"
        aria-label="Your feedback"
        className="block h-[150px] w-full resize-none rounded-2xl border-[1.5px] border-line bg-white px-4 py-3 text-[17px] leading-[1.5] text-ink"
      />
      <button
        disabled={!text.trim() || state === 'sending'}
        className="mt-3 h-[50px] w-full cursor-pointer rounded-[14px] border-0 bg-accent text-base font-medium text-white disabled:cursor-default disabled:opacity-60 lg:max-w-[320px]"
      >
        {state === 'sending' ? 'Sending…' : 'Send'}
      </button>
      <p role="status" className={`mt-2 min-h-[22px] text-[15px] ${state === 'failed' ? 'text-diff-bad' : 'text-diff-ok'}`}>
        {state === 'sent' ? 'Sent. Thank you.' : state === 'failed' ? 'Couldn’t send. Try again later.' : ''}
      </p>
    </form>
  );
}
