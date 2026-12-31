# Deteriorating window: plan

A grade lasts a set time and then goes, unless it is earned again. The glass never looks worn: a pane is perfect until its grade goes, and then clear. The best window ever reached is kept.

## Decided

- **Time limits:** Gold 3 months, Silver 6, Bronze 12. The grade then goes completely; it doesn't step down to a lower one.
- **Several answers to one question:** each answer lasts its own time, and the window shows the best one still in date. Gold in January and Bronze in February shows Gold until April, then Bronze until the next February.
- **A worse answer** doesn't take away a Gold still in date, or renew it.
- **Petals and the centre coin** colour in only while every question under them has a grade, so one lost grade clears them.
- **Once gone,** the pane is clear glass, the same as a question never tried.
- **When the app is opened,** the window first shows as it was last seen on that device, then the panes whose grades have gone go clear one by one.
- **No setting** turns it off.
- **Best window:** the time with the most points (Gold 3, Silver 2, Bronze 1). A trophy button beside Play, Share and full screen swaps it in place, and Share shares whichever window is showing.
- **Reminders:** in the app and from the Android app, a week before grades go, in one grouped message. None on iPhone or the web.
- **Clear window**, in Settings, empties the window to start again. Past answers, session history and the best window are kept. Only Reset progress deletes them.
- **Explained in three places:** two steps in the first-day pop-ups say that grades go and give the time limits; a pop-up on Home the first time grades disappear; and one on the window's page, pointing at the trophy, the first time they open it after grades have disappeared.
- **Existing grades** get their full time from the release, 1 January 2027 (`CLOCKS_START` in `lib/progressStore.ts`).

Two effects of these choices:

- A Gold answer never repeated leaves the window after 3 months, while a Bronze one stays for 12.
- Keeping all 107 at Gold takes about 8 questions a week, every week. Someone who takes longer than 3 months to learn the catechism has all 107 at Gold only if they go back over the early ones as they go.

## Built

| Part | What it does |
| --- | --- |
| `lib/progressStore.ts` | Works out the grade at any time from the saved answers, so nothing new is saved except when Home was last seen on each device, and the dates the window was cleared, which are synced |
| `lib/tips.ts` | The wording of the pop-ups: `gone`, `best` and two steps in `TOUR` |
| Home | Grades that have gone go clear as the app opens, then the pop-up explains it the first time |
| Window's page and full screen | The trophy button. ▶ replays losses as well as gains. A line says how many grades have disappeared, or will next week; a tap on it picks those questions |
| Jump in | Puts grades that go within a week first |
| Question's answers | The date its grade goes |

## Trying it

Start the app with `NEXT_PUBLIC_CLOCKS_START=2020-01-01` and open `/dev/window`. Its buttons fill in example progress dated back from today and open Home. The page exists only in development.

## Still to build: Android

- **Reminder:** the page gives the app the dates, as it does for the Jump in widget, and the phone shows the reminder itself. No server, and no data leaves the phone. It needs notification permission and a new app release. When to ask for permission is not decided.
- **Window widget:** it holds one picture, sent when the app is opened, so it goes on showing grades that have gone until the app is next opened. The page would have to send pictures for later dates too.

## Risks

- **It may put people off.** Someone returning after a year finds an empty window. A pop-up points them to their best window.
- **Safari may delete progress.** WebKit has said it deletes a site's saved data after 7 days of Safari use without a visit, unless the site is on the Home Screen. That would take the best window too. Sync protects against it. Check on a current iPhone.

## More ideas

- **"Save my window" session:** the fewest questions that keep the most.
- **Look ahead:** a slider on the window's page showing it in 1, 3 or 6 months if nothing is practised.
- **Longer life for well-known answers:** each Gold in a row lengthens the limit, as spaced repetition does.
- **Pause:** stop the clock for illness or holidays.
- **Gallery:** past windows by month, not only the best.
- **Badge:** a whole year with no grade lost.

The looks that were tried and not used (fade, dust, tarnish, moss, flaking and cracks) are in [design/window/deteriorating.html](../design/window/deteriorating.html).
