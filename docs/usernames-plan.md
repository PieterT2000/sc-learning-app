# Usernames, profile and leaderboard plan

**Status:** built. The leaderboard must not go live until the [checks below](#before-the-leaderboard-goes-live) are done.

## Summary

Everyone gets a private **Profile** tab with their own figures. Someone who wants a **username** can add one to their sync code. If they then choose to, that name appears on a public weekly **Leaderboard**. Names can be reviewed and removed from a phone.

This replaces two earlier decisions: that leaderboards would exist only inside groups, and that they would need accounts ([scope](scope.md), [production plan](production-plan.md#why-not-email-sign-in)).

## Decisions

| Topic | Decision |
| --- | --- |
| Where it lives | Tabs under the window on the window's page: Questions, Profile, Leaderboard |
| Profile | For everyone, worked out on the device, no sync needed |
| Username | A display name only. Choosing one turns sync on. The sync code is still the only way in |
| Name rules | Unique whatever the capitals; 3 to 20 letters, numbers or underscores; checked against a blocked-word list; can be changed once a week, and the first change can be made at any time, to fix a slip |
| Going public | A separate switch, off until the person turns it on |
| Who can join | 13 and over, asked not to use their real name |
| Who can look | Anyone in the app |
| Ranking | Points this week: the best answer to each question, Gold 3, Silver 2, Bronze 1, so 321 at most |
| Week | Starts at midnight on Sunday, UK time |
| Board | Top 50, plus your own row if you are lower |
| Tapping a name | Shows that person's figures, with Report and Hide |
| New names | Appear at once and are reviewed afterwards |
| Removing a name | The first removal makes them choose another; Ban is there for repeat offenders, and can be lifted |
| False scores | The server refuses impossible ones, and you can remove people. A determined cheat can still get through |
| Unused names | Deleted after 12 months without a sync |
| Catechism | Shorter only. Rows record which catechism, so the Larger can have its own board |

## Profile

Questions at Gold come first, with a bar showing Gold, Silver, Bronze, no grade and not tried. The other figures are tiles below it. The window stays full size on every tab.

| Figure | How it is worked out |
| --- | --- |
| Date joined | The earliest saved answer. Others see only the month and year |
| Questions | Every graded answer, and how many of the 107 have been tried |
| Golds | Questions at Gold out of 107, and every Gold answer given |
| Daily streak | Current and longest run of days with a finished session. Worked out from session history. The saved streak is used where it is longer, because it goes back to before sessions were kept. It drops to 0 after a missed day |
| Longest Gold run | Most Gold answers in a row, across all questions |
| Time practising | The time between events in each session, counting at most 5 minutes for any gap, so an app left open overnight doesn't add hours |
| Most practised question | The question with the most answers |

Answers from before attempt history was kept have no grade or time saved for each one, so Gold answers and Gold runs can be lower than the truth for early users. A question at Gold always counts as at least one Gold answer.

**Days the window stayed full** is left out until the deterioration work decides when a pane is lost.

The username, if there is one, can be added to the "Share your window" picture with a tick box that starts off.

## Joining the leaderboard

Turning on "Show me on the leaderboard" opens one screen that:

1. Lists exactly what becomes public: the username, weekly points and every profile figure.
2. Says that being listed shows strangers that this person practises a catechism.
3. Asks them to confirm they are 13 or over, are not using their real name, and accept short rules on names.

Turning it off removes them from the board and deletes their public figures at once. The username is kept.

## Reviewing names

- New public names are not emailed, so look at the review page regularly.
- The review page lists every name, newest first, with reported ones at the top. Each has **Remove** and **Ban**. A second tab lists banned people, each with **Unban**. It works on a phone.
- **Remove** takes the name off the board at once and blocks it for everyone. At their next sync the person is asked to choose another. Progress and sync are untouched.
- **Ban** also stops that sync code from having a username or joining again, and the app tells the person so. Someone could start a new code, so it slows people down rather than stopping them.
- **Unban** lets that sync code choose a new username and join again. The old name stays blocked.
- A ban outlasts Reset progress, Delete synced copy and the 12-month limit, or deleting would lift it. Only the profile id, the banned name and the date are kept.
- **Report** emails the support address (for the first three reports of a name) and moves the name to the top of the review page. **Hide** removes someone from your own view, on that device.
- If a report's email fails, the name is still at the top of the review page.

The review page is not open to the public. Anyone can type its address, but they reach a Cloudflare Access sign-in, and only John's and David's email addresses are let through. Access covers both `/admin` and `/api/admin`, and nothing in the app links to them. The server also checks Access's signed token itself, and refuses everyone if Access isn't set up.

## How it works

- **Ownership.** The device makes a third value from the sync code, a profile id, in the same way as the id and key in `lib/sync.ts`. It proves who owns the name. It differs from the id of the encrypted copy, so the database doesn't record which copy belongs to which name.
- **Encryption stays.** Answers and session history are still unreadable to us. Only the username and, for people who join, the points and figures are readable.
- **When figures are sent.** After a successful sync, so they include every device. A failure here never shows as a sync error or interrupts practice.
- **Server checks.** The server decides which week it is. It refuses points over 321, more than 107 questions, and figures that contradict each other, such as more Gold answers than answers. Ties go to whoever reached the score first.
- **Deleting.** Reset progress and Delete synced copy also delete the username and public figures, and say so first. "Turn off on this device" leaves the name in place, and says so.
- **Offline.** The Profile tab works. The Leaderboard tab says it needs a connection.

### Tables

`profiles`: profile id, a random public id (used by Report and Hide), username, lower-case username (unique), when it was last changed, whether it is public, removed or banned, number of reports, catechism, week, points, when the points were reached, the public figures, and when it last synced.

`blocked_names`: names that have been removed.

### Routes

| Route | Does |
| --- | --- |
| `/api/profile` | Read, save and delete your own name and figures (`lib/myProfile.ts` calls it) |
| `/api/leaderboard` | The top 50 with their figures, and your own rank |
| `/api/leaderboard/report` | Reports a name |
| `/admin` and `/api/admin` | The review page, behind Cloudflare Access |

All but the review page use the existing same-site check and request limits (`lib/apiGuard.ts`).

## Order of work

Merging to `main` puts a change live, so the tools for removing names go in before any name can be public.

| Order | Pull request | Holds |
| --- | --- | --- |
| 1 | Mockups | The three tabs, choosing a name, joining, someone else's figures and the review page, on a phone and a wide screen. Approved before building |
| 2 | Profile tab | The tabs and the private figures, with a self-test. No server work |
| 3 | Usernames | The tables, `/api/profile`, choosing and changing a name, deletion, and the share picture |
| 4 | Review page | Cloudflare Access, Remove, Ban and Unban |
| 5 | Leaderboard | Joining, points, the board, Report and Hide, and deleting unused names |

Pull requests 3 to 5 each update the privacy policy for what they add. Pull request 5 also updates `scope.md`, `roadmap.md` and the Data safety answers in the [Play Store plan](play-store-plan.md).

**Self-tests** cover the week boundary when the clocks change, points, each figure, two people claiming one name at the same moment, refused scores, a removed name staying blocked, a ban surviving deletion, unbanning, deletion, and the review page refusing anyone without a valid token.

## Before the leaderboard goes live

- [ ] **Data protection impact assessment.** The ICO's Children's Code requires one for a service children are likely to use. Religion is specially protected data, so the assessment must cover publishing it with explicit consent.
- [ ] **Google Play forms.** Names and figures seen by others change the Data safety and content rating answers.
- [ ] **Google Play's rules on content from users.** They ask for accepted terms, moderation, and reporting and blocking in the app. They don't mention usernames, but the definition appears to cover them.
- [ ] **Cloudflare Access** set up for John and David ([steps](deployment.md#reviewing-names)). Check its current price.
- [ ] **Wording** of the joining screen, the rules on names and the privacy policy, written or approved by John.

## Risks

| Risk | Answer |
| --- | --- |
| A rude name is public until someone reports it or looks at the review page | The blocked-word list catches common ones, and a report is emailed. If it becomes a problem, switch to approving names first |
| Reports of names use up the day's email allowance, which grade reports share | Only the first three reports of a name are emailed, and each caller can send five a minute |
| A leaderboard encourages rushing or competing over scripture teaching | It is off by default, resets weekly, and nothing prompts people to join or return |
| The Larger Catechism branch rewrites much of `lib/sync.ts`, and is staying on its branch for a while | Build this on `main` without waiting. Put new code in its own files, with as few changes to `lib/sync.ts` as possible, so that branch can take them in later |
| The deterioration work changes progress too | The profile's sums go in their own file |

## Left out

Groups stay on the roadmap. Badges and last week's winners are in [ideas.md](ideas.md). Signing in with a username, recovering a lost code and showing someone's window to others are not planned.
