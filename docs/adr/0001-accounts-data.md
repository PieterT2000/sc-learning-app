# ADR 0001: Where progress lives once there are accounts

**Status:** Proposed
**Date:** 2026-12-22
**Deciders:** the maintainers

## Context

Accounts and syncing across devices come after v1 ([scope](../scope.md), [roadmap](../roadmap.md)). Today everything is kept in the browser's `localStorage` by three modules: `lib/progressStore.ts` (medals and every attempt), `lib/sessionStore.ts` (session history) and the settings in `progressStore.ts`. About 20 files call them, and every call is synchronous: a component reads progress while it draws and writes an answer the moment it is graded.

The roadmap says to "turn `lib/progressStore.ts` into a storage interface: `localStorage` when signed out, Supabase when signed in". That makes the server the main copy for signed-in users.

What matters here:

- The app is a PWA that opens offline, and a session can be practised on a weak phone signal. An answer graded with no connection must not be lost.
- Signing in is optional. Someone who never signs in must keep working exactly as now.
- Signing in moves the progress already on the device to the account.
- The data is small: a few hundred bytes an attempt, so years of practice is well under a megabyte.
- The data is almost all additions. An attempt, once made, never changes; a session is added and then has runs and events added to it. Medals, "slipping", streaks and session counts can all be worked out from those additions.

## Decision

Keep `localStorage` as the main copy on every device, signed in or not. When signed in, send changes to the account in the background and bring in changes from other devices, merging the two. The calls the components make stay synchronous and unchanged.

## Options considered

### A: The device copy stays the main copy, synced in the background (chosen)

| | |
| --- | --- |
| Complexity | Medium: one sync module; the merge already exists (`lib/progressFile.ts`, used by Import progress) |
| Change to callers | None |
| Offline | Works as now; changes wait and are sent when the connection is back |
| Risk | The merge must be right, but it can be checked by a self-test like the others |

### B: The server is the main copy when signed in (the roadmap's plan)

| | |
| --- | --- |
| Complexity | High |
| Change to callers | Every read and write becomes asynchronous: about 20 files, with loading states on screens that draw at once today |
| Offline | Answers given offline need a queue on the device, which brings back a device copy and its merge anyway |
| Risk | Two code paths (signed in and signed out) for every read and write |

### C: A ready-made sync library (for example a local database that syncs itself)

| | |
| --- | --- |
| Complexity | Low to write, high to own: a new dependency and its storage format |
| Change to callers | Large: data moves out of `localStorage` into the library's own store |
| Offline | Good |
| Risk | Far more than this amount of data needs |

## Trade-off analysis

B looks simpler on paper but costs the most: every caller changes, and offline use forces a device copy and a merge on it anyway. A does that merge once, on purpose, and leaves the callers alone.

The merge already exists: Import progress's merge option (`mergeProgress` and `mergeSessions` in `lib/progressFile.ts`) joins two copies, and sync uses the same functions. It works because the data is almost all additions:

- **Attempts:** the two lists are joined, the same attempt is kept once, and the result is sorted by time; the higher `best` and the newer `last` are kept.
- **Sessions:** joined by session id; where both have one, the one with more in it is kept. A session id is its start time on one device, so the same session on two devices only happens when one copy came from the other.
- **Streak:** taken from whichever copy finished a session last. Enough for now; rebuild it day by day from the sessions when streaks are shown.
- **Settings:** the most recently changed copy wins, as a whole. This is the one part not in `progressFile.ts`.

On the server, one row a user for each store (progress, sessions, settings) holding the JSON, with Supabase row-level security so a user reads and writes only their own row. A write sends the merged copy with the version number it was read at; if another device wrote first, read again, merge again and retry.

## Consequences

- Easier: callers, offline use and the signed-out experience don't change. Accounts can be built and tested without touching the screens.
- Harder: the merge has to be right, now for every sync rather than an occasional import. `npm run test:progress` already checks it; add a retry after another device wrote first.
- Each store's data shape becomes a contract with the server: changing it needs a migration on both sides, as the `-v4` key and `migrateLegacy` already do on the device.
- To revisit: if attempts ever grow past a few megabytes a user, move attempts to their own table, one row an attempt, and keep the rest as JSON.

## Action items

1. Once accepted, mark this ADR accepted in the roadmap item that links to it.
2. Add the settings merge beside `mergeProgress` and `mergeSessions`, with checks in `npm run test:progress`.
3. Add the Supabase tables and row-level security, then the background sync: on sign-in, on opening the app, and after each change, waiting a few seconds so a session sends once rather than after every answer.
4. Update the privacy policy before accounts ship (already on the roadmap).
