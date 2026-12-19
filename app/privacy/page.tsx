import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Privacy policy · Catechesis',
  description: 'What Catechesis does with your voice, your progress and your device.',
};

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

/** Written to match what the app does today. Change it when what is sent where changes (see docs/roadmap.md). */
export default function PrivacyPage() {
  return (
    <main className="mx-auto min-h-[100dvh] max-w-[420px] bg-page px-6 py-10">
      <a href="/" className={`${link} text-[15px]`}>
        ← Back to the app
      </a>
      <h1 className="mt-5 text-2xl font-semibold text-ink">Privacy policy</h1>
      <p className="mt-1 text-[13px] text-muted">Last updated 19 December 2026</p>

      <p className="mt-5 text-[15px] leading-relaxed text-[#444]">
        Catechesis helps you learn the Westminster Shorter Catechism by saying the answers aloud. In short: there is no account and no tracking,
        your progress stays on your device, and your voice is sent to a speech service only to be turned into text.
      </p>

      <Section title="What stays on your device">
        <p>
          Your progress (each question&rsquo;s medal, and every attempt with its date, grade and the words you got right or missed) and your
          settings are kept in your browser&rsquo;s storage on your device. They are never sent to the app&rsquo;s server, and they are not shared
          between your devices. Resetting your progress in Settings, or clearing this site&rsquo;s data in your browser, deletes them.
        </p>
        <p>
          The app also keeps a copy of its own files on your device, so it opens without a connection. That copy holds no personal information.
        </p>
      </Section>

      <Section title="When you answer by voice">
        <p>
          While a session is listening, your microphone audio is sent to the app&rsquo;s server and passed on to a speech-to-text service, which
          returns the words. The main service is <a className={link} href="https://openai.com/policies/privacy-policy">OpenAI</a>; if it is not
          available the audio goes to <a className={link} href="https://groq.com/privacy-policy">Groq</a> instead. Short pieces of audio are also
          checked for voice commands such as &ldquo;done&rdquo; and &ldquo;skip&rdquo;, by Groq or OpenAI.
        </p>
        <p>
          The app does not save your audio or the words that come back. Its server keeps a log of which service answered and how long it took,
          but not what was said. How long OpenAI and Groq keep what they receive is up to them: see their policies.
        </p>
        <p>
          If the microphone is blocked, or the speech services can&rsquo;t be reached, you can type your answers instead and nothing is sent.
        </p>
      </Section>

      <Section title="When the app reads aloud">
        <p>
          The text of each question, and the app&rsquo;s spoken feedback (which can quote words you said), is sent to{' '}
          <a className={link} href="https://privacy.microsoft.com/en-us/privacystatement">Microsoft Azure Speech</a>, which sends back the voice.
          If that is not available, your browser&rsquo;s own voice reads it on your device.
        </p>
      </Section>

      <Section title="Microphone, motion and screen">
        <p>
          The app asks for the microphone when it opens, and uses it only while a session or the microphone test in Settings is running. It
          reads your phone&rsquo;s motion, if you allow it, to tilt the window on the home screen; that never leaves your device. During a session
          it asks your phone to keep the screen on.
        </p>
      </Section>

      <Section title="What the app doesn&rsquo;t do">
        <p>
          It has no accounts, no advertising, no analytics or tracking, and sets no cookies. Your information is not sold or shared with anyone
          other than the services above, which are used only to do the job described.
        </p>
      </Section>

      <Section title="Hosting">
        <p>
          The site is hosted by <a className={link} href="https://vercel.com/legal/privacy-policy">Vercel</a>, which, like any host, handles
          standard details of each request (such as your IP address and browser type) in its logs.
        </p>
      </Section>

      <Section title="Changes">
        <p>
          Signing in and syncing progress between devices is planned. This page will be updated before that is added, and the date above will
          change whenever the page does.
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
    </main>
  );
}
