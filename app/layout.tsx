import type { ReactNode } from 'react';
import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { SITE_URL } from '@/lib/site';
import RegisterServiceWorker from '@/components/RegisterServiceWorker';

// Bundled rather than fetched from Google at build time, which has broken builds.
const notoSerif = localFont({
  src: './fonts/noto-serif-latin.woff2',
  weight: '400 700',
  display: 'swap',
  adjustFontFallback: 'Times New Roman',
  variable: '--font-noto-serif',
  fallback: ['Georgia', 'Times New Roman', 'serif'],
});

const DESCRIPTION =
  'Learn the Westminster Shorter Catechism by heart, out loud. It asks the question, you say the answer, and it shows the words you missed. Free, no sign-up.';

// What the app is, in the form search engines and AI assistants read (schema.org). The screens are mostly buttons, so little else says it.
const ABOUT = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Catechesis',
  url: SITE_URL,
  description:
    'Catechesis is a free web app that listens to you recite the Westminster Shorter Catechism and shows which words you missed. It covers all 107 questions and answers.',
  applicationCategory: 'EducationalApplication',
  operatingSystem: 'Any',
  browserRequirements: 'Requires JavaScript',
  inLanguage: 'en-GB',
  isAccessibleForFree: true,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'GBP' },
  featureList: [
    'Reads each question aloud and listens to the spoken answer',
    'Grades every answer Gold, Silver or Bronze against the 1647 wording',
    'Hands-free practice',
    'Typed answers',
    'Works offline with typed answers',
  ],
  about: { '@type': 'CreativeWork', name: 'Westminster Shorter Catechism', datePublished: '1647' },
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  alternates: { canonical: './' }, // each page's own path on the main address
  title: 'Catechesis: memorise the Westminster Shorter Catechism aloud',
  description: DESCRIPTION,
  // Link previews in WhatsApp, Facebook and the like; the picture is app/opengraph-image.jpg.
  openGraph: { siteName: 'Catechesis', type: 'website', locale: 'en_GB' },
  twitter: { card: 'summary_large_image' },
  applicationName: 'Catechesis',
  // The home-screen name and standalone mode on iOS (the manifest covers Android).
  appleWebApp: { capable: true, title: 'Catechesis', statusBarStyle: 'default' },
};

// The colour of the browser's address bar or the installed app's status bar; same as manifest.ts. WindowFullScreen.tsx
// turns it black while open. viewportFit 'cover' draws the page under the phone's bottom bar (the gesture bar on
// Android, the home bar on iPhone), so that bar takes the page's colour; things at the bottom keep clear of it with
// env(safe-area-inset-bottom).
export const viewport: Viewport = { themeColor: '#f8f7f4', viewportFit: 'cover' };

/**
 * Marks a new user's page (html[data-first]) before anything is drawn, so Home doesn't show for a moment before the
 * opening. New: nothing answered, no sync, not been through the opening, and not sent here by a link to a page or by
 * the Android app's Jump in widget. The keys are those of lib/progressStore.ts, sessionStore.ts, sync.ts and tips.ts.
 */
const MARK_NEW_USER = `try{var s=localStorage;if(location.pathname=='/'&&!location.hash&&!/start=jump-in/.test(location.search)&&!s['catechesis-progress-v4']&&!s['catechesis-sessions-v1']&&!s['catechesis-sync-v1']&&!/"tour"/.test(s['catechesis-tips-v1']||''))document.documentElement.dataset.first=''}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The scripts below mark the page before React runs, so React must not mind the difference.
    <html lang="en" className={notoSerif.variable} suppressHydrationWarning>
      <body className="m-0 bg-page font-serif text-ink">
        <script dangerouslySetInnerHTML={{ __html: MARK_NEW_USER }} />
        {/* Hides Home, which is in the page as sent, while /#about loads in its place. */}
        <script dangerouslySetInnerHTML={{ __html: "location.hash.toLowerCase()==='#about'&&document.documentElement.classList.add('about')" }} />
        {children}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ABOUT) }} />
        <noscript>{ABOUT.description} It needs JavaScript to run.</noscript>
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
