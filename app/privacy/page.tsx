import type { Metadata } from 'next';
import { PrivacyPolicy } from '@/components/PrivacyPolicy';

export const metadata: Metadata = {
  title: 'Privacy policy · Catechesis',
  description: 'What Catechesis does with your voice, your progress and your device.',
};

/** The policy at its own address, for links from outside the app. In the app it opens as a sheet in Settings. */
export default function PrivacyPage() {
  return (
    <main className="mx-auto min-h-[100dvh] max-w-[420px] bg-page px-6 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-10">
      <a href="/" className="text-[15px] text-accent underline underline-offset-2">
        ← Back to the app
      </a>
      <h1 className="mt-5 text-2xl font-semibold text-ink">Privacy policy</h1>
      <PrivacyPolicy />
    </main>
  );
}
