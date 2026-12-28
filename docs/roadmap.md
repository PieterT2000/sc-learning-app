# Roadmap

Open work only. What the app does today is described in the [README](../README.md); what's in and out of scope is in [scope.md](scope.md).

## UI redesign

The approved screens are described in [design/README.md](../design/README.md) and are all built.

Still to design:

- [ ] **The window.** Its own design session for the real window (wooden frame, lead, glass, rain on the glass) and its weather. Home has a flat window with drifting clouds until then.
- [ ] **First-run screen.** Asking for the microphone and introducing the window.
- [ ] **When things go wrong.** Microphone permission denied, no speech heard, no connection to the speech service, and typing when there's no microphone.

Still to build:

- [ ] **Settings rows.** Reading voice, Test microphone, Text size, Sky, Share your window, Back up progress and About. Only Learning options and Reset progress are built.

## v1: public launch

- [ ] **PWA: check on real phones.** The manifest, icons and service worker are built (see the README). Still to check: Add to Home Screen on iOS and Android, that the icon and name look right, that the installed app asks for and keeps the microphone permission (iOS especially), that it picks up a new deploy, and that it opens in airplane mode with the offline bar clear of the status bar.
- [ ] **First-run screen.** One screen explaining the voice loop, which also asks for mic permission.
- [ ] **Review the grading dictionary.** Check each question in `lib/gradingDictionary.json` and set its `reviewed` flag. The Larger's, `lib/gradingDictionary-larger.json`, is a first draft: none of its 196 questions has been reviewed.
- [ ] **Try long answers on a real phone.** Larger Q99, Q105, Q145, Q151 and Q195 take over 2 minutes to say. Check that one is recorded, transcribed within the time limits and graded, and that it is read aloud to the end.
- [ ] **Ask testers to reset progress at launch.** Answers given before session history have no session, so a fresh start gives the fullest session history.
- [ ] **Usage tracking.** OpenAI spend and Groq requests per day, Azure characters per month, and the client error rate, so we know before a limit or a budget runs out. `/api/transcribe` logs which service answered each request.

## After v1

### 1. Accounts and sync

- [ ] Supabase project: auth, Postgres, row-level security on every user table
- [ ] Update the privacy policy (`components/PrivacyPolicy.tsx`) before accounts ship: it says there are no accounts and that progress never leaves the device
- [ ] Anonymous use by default; signing in (magic link or Google) moves local progress to the account
- [ ] Turn `lib/progressStore.ts` into a storage interface: `localStorage` when signed out, Supabase when signed in

### 2. Streaks, badges, groups and leaderboards

- [ ] Show streaks and badges (finished sessions are already counted in `localStorage`)
- [ ] Groups joined by invite code
- [ ] Leaderboards per group

## Unscheduled

- Accessibility pass: focus states, screen-reader announcements for the transcript, reduced motion for the mic animation, contrast on the diff colours
- Content-Security-Policy header, tested against the live site
- Tune the silence thresholds in `lib/handsFreeConfig.ts` against real recordings
- Grow the spelling and hard-word lists in `lib/gradingDictionary.json` from real Groq transcripts
- Tests beyond the grading and progress self-tests: the Hands-Free flow, and one end-to-end run in a browser
- If Groq's free tier changes, Deepgram Nova-3 (about $58 a month) is the backup for speech-to-text
