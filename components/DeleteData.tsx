import type { ReactNode } from 'react';
import { mailtoLink, SUPPORT_EMAIL } from '@/lib/support';

const REQUEST = mailtoLink(
  'Delete my Catechesis data',
  'Please delete the grade reports or feedback I sent.\n\nQuestion number(s), for grade reports: \nWhat it was about, for feedback: \nRoughly when I sent them: \n',
);

/** How to have data deleted, shown in Settings. Its address, /#settings-delete, is the one given to Google Play. `reset` is Reset progress's text and button. */
export function DeleteData({ reset }: { reset: ReactNode }) {
  return (
    <div className="mt-3 text-[15px] leading-relaxed text-ink">
      <h3 className="font-semibold">Progress and session history</h3>
      {reset}
      <p className="mt-3 text-[13px] text-muted">
        If you use sync, we can&rsquo;t delete the synced copy for you, because we can&rsquo;t tell whose it is. To delete only that copy, use Settings, then
        Sync across devices.
      </p>
      <h3 className="mt-5 border-t border-line pt-3 font-semibold">Grade reports and feedback you sent</h3>
      <p className="mt-3">
        These are emails with no name on them, so tell us roughly when you sent them, and the question number or what your feedback was about. We will
        delete them.
      </p>
      <a
        href={REQUEST}
        className="mt-3 flex h-[50px] w-full items-center justify-center rounded-[14px] border-[1.5px] border-diff-bad bg-white text-base font-medium text-diff-bad no-underline lg:max-w-[320px]"
      >
        Email a deletion request
      </a>
      <p className="mt-2 text-[13px] text-muted">Or write to {SUPPORT_EMAIL}.</p>
      <h3 className="mt-5 border-t border-line pt-3 font-semibold">Voice recordings</h3>
      <p className="mt-3">The app does not save them, so there is nothing to delete.</p>
    </div>
  );
}
