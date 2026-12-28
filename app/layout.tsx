import type { ReactNode } from 'react';
import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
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

export const metadata: Metadata = {
  title: 'Catechesis',
  description: 'Voice-first memorisation of the Westminster Shorter and Larger Catechisms',
  applicationName: 'Catechesis',
  // The home-screen name and standalone mode on iOS (the manifest covers Android).
  appleWebApp: { capable: true, title: 'Catechesis', statusBarStyle: 'default' },
};

// The colour of the browser's address bar or the installed app's status bar; same as manifest.ts. WindowFullScreen.tsx
// turns it black while open. viewportFit 'cover' draws the page under the phone's bottom bar (the gesture bar on
// Android, the home bar on iPhone), so that bar takes the page's colour; things at the bottom keep clear of it with
// env(safe-area-inset-bottom).
export const viewport: Viewport = { themeColor: '#f8f7f4', viewportFit: 'cover' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={notoSerif.variable}>
      <body className="m-0 bg-page font-serif text-ink">
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
