import type { ReactNode } from 'react';
import localFont from 'next/font/local';
import './globals.css';

// Bundled rather than fetched from Google at build time, which has broken builds.
const notoSerif = localFont({
  src: './fonts/noto-serif-latin.woff2',
  weight: '400 700',
  display: 'swap',
  adjustFontFallback: 'Times New Roman',
  variable: '--font-noto-serif',
  fallback: ['Georgia', 'Times New Roman', 'serif'],
});

export const metadata = {
  title: 'Catechesis',
  description: 'Voice-first Westminster Shorter Catechism memorization',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={notoSerif.variable}>
      <body className="m-0 bg-page font-serif text-ink">{children}</body>
    </html>
  );
}
