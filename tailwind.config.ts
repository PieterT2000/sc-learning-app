import type { Config } from 'tailwindcss';

/**
 * Design tokens: steel-blue accent, warm cards, the diff + answer-level
 * palette. Components use these semantic names, not raw hex.
 */
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // `mouse:` styles apply only with a mouse or trackpad, not a touchscreen.
      screens: { mouse: { raw: '(hover: hover) and (pointer: fine)' } },
      colors: {
        accent: { DEFAULT: '#3d5a80', soft: '#f0f4f8' },
        page: '#f8f7f4',
        card: '#faf9f6',
        ink: '#2a2a2a',
        muted: '#888888',
        line: '#d0cec8',
        diff: {
          ok: '#2d8a5e',
          'ok-bg': '#e6f5ed',
          bad: '#c0392b',
          'bad-bg': '#fde8e6',
          miss: '#6b6965',
          'miss-bg': '#ebeae6',
        },
        // How well a question has been answered (see lib/scoring.ts).
        level: { none: '#55524d', bronze: '#a45d2b', silver: '#a9bfd3', gold: '#e0ac10' },
      },
      fontFamily: {
        // next/font (app/layout.tsx) exposes Noto Serif as this CSS variable.
        // Both keys point at it so nothing falls back to a system sans.
        serif: ['var(--font-noto-serif)', 'Georgia', 'Times New Roman', 'serif'],
        sans: ['var(--font-noto-serif)', 'Georgia', 'Times New Roman', 'serif'],
      },
      keyframes: {
        // The speech lab's note that an answer was graded again.
        regraded: { from: { backgroundColor: '#f5d98a' }, to: { backgroundColor: '#f5d98a55' } },
        micpulse: {
          '0%, 100%': { transform: 'scale(1)', opacity: '1' },
          '50%': { transform: 'scale(1.08)', opacity: '0.7' },
        },
        // While picking several: picked questions rock, picked areas (Categories) shift side to side.
        wiggle: {
          '0%, 100%': { transform: 'rotate(-3deg)' },
          '50%': { transform: 'rotate(3deg)' },
        },
        'wiggle-x': {
          '0%, 100%': { transform: 'translateX(-2.5px)' },
          '50%': { transform: 'translateX(2.5px)' },
        },
        rise: {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'none' },
        },
        drop: {
          from: { opacity: '0', transform: 'translateY(-24px)' },
          to: { opacity: '1', transform: 'none' },
        },
        fade: { from: { opacity: '0' } },
      },
      animation: {
        regraded: 'regraded 1.2s ease-out both',
        micpulse: 'micpulse 2s infinite',
        rise: 'rise .35s .45s both',
        come: 'rise .3s ease-out both',
        drop: 'drop .35s .45s both',
        // The app's opening: in CSS, so it plays from the first paint, before the JavaScript arrives.
        'intro-drop': 'drop 1.6s ease-out both',
        'intro-fade': 'fade 1.6s ease-out both',
        wiggle: 'wiggle .3s ease-in-out infinite',
        'wiggle-x': 'wiggle-x .3s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

export default config;
