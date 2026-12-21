import type { ReactNode } from 'react';

const REPO = 'https://github.com/PieterT2000/sc-learning-app';
// An email address to show as well, set in the hosting settings (not stored in the code).
const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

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
      <p className="mt-1 text-[13px] text-muted">Last updated 21 December 2026</p>

      <Section title="Sent externally">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            The <strong className="font-semibold text-ink">audio</strong> of your spoken answer is sent to{' '}
            <a className={link} href="https://openai.com/policies/privacy-policy">OpenAI</a>, or to{' '}
            <a className={link} href="https://groq.com/privacy-policy">Groq</a> if OpenAI is unavailable, to be turned into text.
          </li>
          <li>
            Anything you <strong className="font-semibold text-ink">hear</strong> is sent as text to{' '}
            <a className={link} href="https://privacy.microsoft.com/en-us/privacystatement">Microsoft Azure Speech</a> to be 
            turned into speech. If Azure is not available, the browser's voice will be used. 
            This includes catechism questions and spoken feedback regarding your answer.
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
          Your progress, session history and settings are stored in your browser and never leave your device. Reset progress in Settings, or clear
          this site&rsquo;s data in your browser to delete everything.
        </p>
      </Section>

      <Section title="Hosting">
        <p>
          The site is hosted by <a className={link} href="https://vercel.com/legal/privacy-policy">Vercel</a>, which logs standard request details
          such as your IP address.
        </p>
      </Section>

      <Section title="Questions">
        <p>
          Open an issue at <a className={link} href={`${REPO}/issues`}>github.com/PieterT2000/sc-learning-app</a>
          {CONTACT_EMAIL ? (
            <>
              , or write to <a className={link} href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
            </>
          ) : null}
          .
        </p>
      </Section>
    </>
  );
}
