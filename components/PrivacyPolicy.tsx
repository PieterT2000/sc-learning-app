import type { ReactNode } from 'react';
import { SUPPORT_EMAIL } from '@/lib/support';

const REPO = 'https://github.com/MunnsCode/Catechesis';

const link = 'text-accent underline underline-offset-2';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-7">
      <h2 className="text-lg font-semibold text-ink">{title}</h2>
      <div className="mt-2 space-y-3 text-[15px] leading-relaxed text-[#444]">{children}</div>
    </section>
  );
}

/**
 * The privacy policy text, shown in a sheet in Settings and on /privacy.
 * Written to match what the app does today. Change it when what is sent where changes (see docs/roadmap.md).
 */
export function PrivacyPolicy() {
  return (
    <>
      <p className="mt-1 text-[13px] text-muted">Last updated 31 December 2026</p>

      <Section title="Sent externally">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            The <strong className="font-semibold text-ink">audio</strong> of your spoken answer is sent to{' '}
            <a className={link} href="https://www.cloudflare.com/privacypolicy/">Cloudflare</a> to be turned into text.
          </li>
          <li>
            Spoken <strong className="font-semibold text-ink">feedback</strong> on your answer is sent as text to{' '}
            <a className={link} href="https://policies.google.com/privacy">Google Cloud Text-to-Speech</a> to be 
            turned into speech. It can quote words from your answer. If Google is not available, the browser's voice will be used.
            Catechism questions and answers are recordings kept in the app, so they are not sent.
          </li>
          <li>
            If you <strong className="font-semibold text-ink">report a grade</strong> and tap Send, the question number, what you said or typed
            for it, the grade given and the grade you expected are emailed to {SUPPORT_EMAIL} through{' '}
            <a className={link} href="https://www.cloudflare.com/privacypolicy/">Cloudflare</a>. No audio or progress is included, and nothing is sent
            until you tap Send. To have a report deleted, write to that address with the question number and roughly when you sent it.
          </li>
          <li>
            If you <strong className="font-semibold text-ink">give feedback</strong> in Settings and tap Send, your message is emailed to {SUPPORT_EMAIL}{' '}
            through <a className={link} href="https://www.cloudflare.com/privacypolicy/">Cloudflare</a>. Nothing about you is added to it, so include your
            contact details if you would like a reply.
          </li>
        </ul>
        <p>
          The app does not save any audio. Each service&rsquo;s own policy says how long it keeps what it receives.
        </p>
        <p>
          <strong className="font-semibold text-ink">If you type your answers, no audio is recorded or sent anywhere.</strong>
        </p>
      </Section>

      <Section title="Kept on device">
        <p>
          Your progress, session history, settings and which tips you have seen are stored in your browser, and stay on your device unless you turn on sync. Reset progress in
          Settings, or clear this site&rsquo;s data in your browser to delete everything.
        </p>
        <p>
          The Android app also keeps a picture of your window, how many questions you have answered and your next recommended questions on
          your phone, for its home-screen widgets.
          Uninstalling the app deletes them.
        </p>
      </Section>

      <Section title="If you turn on sync">
        <p>
          Sync is off until you turn it on in Settings. It keeps a copy of your progress and session history with{' '}
          <a className={link} href="https://www.cloudflare.com/privacypolicy/">Cloudflare</a>, so your other devices can use it. The copy is encrypted on
          your device with your sync code, which is never sent, so we can&rsquo;t read it. It has no name or email address attached. We can see only its
          size and when it last changed.
        </p>
        <p>
          The copy is kept until you delete it: tap &ldquo;Delete synced copy&rdquo; or reset your progress in Settings. Turning sync off on one device,
          or clearing your browser&rsquo;s data, does not delete it. Without the code we can&rsquo;t tell which copy is yours, so we can&rsquo;t delete it for you.
        </p>
      </Section>

      <Section title="Hosting">
        <p>
          The site is hosted by <a className={link} href="https://www.cloudflare.com/privacypolicy/">Cloudflare</a>, which logs standard request details
          such as your IP address. The site also uses your IP address to limit how many requests can be made, to prevent misuse.
        </p>
      </Section>

      <Section title="Questions">
        <p>
          Write to <a className={link} href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>, or open an issue at{' '}
          <a className={link} href={`${REPO}/issues`}>github.com/MunnsCode/Catechesis</a>.
        </p>
        <p>
          The microphone test in Settings can prepare an email to that address with a report of what your device did: your browser and device
          details, your microphone&rsquo;s name, how loud each recording was, and what the speech service heard from the test line. It opens in your own
          email app and is only sent if you press Send. The recording the test makes is never part of that email, and is not saved. Only the time and result of your last test are kept, on your device.
        </p>
      </Section>
    </>
  );
}
