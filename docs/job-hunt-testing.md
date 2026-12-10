# Job hunt features: testing checklist

For Kyle to go through at the end. Plan: `docs/job-hunt-plan.md`.

## Setup for the automatic checks

- Web dev server with a scratch database:
  `cd apps/web && APP_PASSWORD=test-pass-123 DATA_DIR=<scratch dir> bun --bun vite dev --port 3010 --host 127.0.0.1`
- Fake JobSpy and Playwright: `python3 scripts/mobile-e2e/fake_services.py 1`
- Phone: `scripts/pixel/px.py start`, `px.py install`, `px.py launch`, sign in with the password at `http://localhost:3010`. Finish with `px.py done`.
- Scripts: `python3 scripts/mobile-e2e/<script>.py http://127.0.0.1:3010 <scratch dir>/job-app-bot.db`
- Shared helpers: `cd packages/shared && bun test`

## Phase 0: groundwork

Automatic (9 Dec):
- e2e_mobile_api 13/13, e2e_tasks 10/10, e2e_search 2/2
- `scripts/migrate-check.mjs`: all tables in all five files
- `bun test` in packages/shared: 20/20
- Pixel: debug app signed in to the local server and listed the test jobs

Only you can check:
- [ ] After the deploy, the production database still opens and your jobs are all there (the new tables and columns are added on start).

## Phase 1: German sources

Automatic (9 Dec):
- e2e_german_sources 20/20 (fake Arbeitsagentur, Arbeitnow, Himalayas): badges, merge across sources, agency tagging, hide agencies, English only, unknown source reported, add keeps details, agency ad saves the agency
- Earlier suites still pass: e2e_mobile_api 13/13, e2e_tasks 10/10, e2e_search 2/2
- Live APIs (script): Arbeitsagentur 30 results with 6 agency ads tagged, Himalayas 30, Arbeitnow 5

Only you can check:
- [ ] Find → "React Native" (and your other titles) with the real sources on the production server. Are the results useful? Too many agencies?
- [ ] Open an Arbeitsagentur ad from "via Arbeitsagentur ↗" and from "Open ad" (one goes to the BA page, the other to the employer when there is one).
- [ ] Blue Card badge: does "€70–75k · Blue Card ✓" match what you expect? Turn it off in Settings → Job search if you don't need it.
- [ ] Text fields on Android are light boxes in dark mode now (NitroUI can't color Android input text yet). OK?

## Phase 2: companies and watchlist

Automatic (10 Dec):
- e2e_companies 18/18 (fake careers feeds): add by link, watch, first check not news, new opening is news only when it matches the keywords, removed opening drops off, add opening keeps text and company, readable error for a missing board, Personio XML, same company not added twice, a tracked Lever job remembers the board, merge
- Live careers feeds (script): Greenhouse, Lever, Ashby, Personio, Recruitee, Workable, SmartRecruiters all read

Only you can check:
- [ ] Add 3–5 companies you care about by their careers page link. Do they find the board? (Teamtailor is untested.)
- [ ] After a day or two: does "New at watched companies" show the right openings? Adjust Settings → Job search → keywords.
- [ ] Companies → Agencies after saving an agency ad from Find.

## Phase 3: recruiters

Automatic (10 Dec):
- e2e_recruiters 19/19: pitch with an unnamed client, agency saved, follow-ups, named client, reveal by another spelling, merge offer and merge, timeline order, status and note, in-house recruiter, empty role refused

Only you can check:
- [ ] Log a real recruiter message you got recently. Is the form quick enough on the phone? Anything missing (e.g. day rate for freelance roles)?
- [ ] "Client named? Add it" on one of them, and whether the merge question makes sense.
- [ ] Follow-up reminders show at the top of Jobs. There's no push notification yet, only that list.

## Phase 4: interviews

Automatic (10 Dec):
- e2e_interviews 10/10: add sets Interviewing, upcoming list, move, calendar link and .ics, past interview waits for an outcome, passed, cancelled, rejected sets the job to Rejected, timeline, bad time refused

Only you can check:
- [ ] "Add to calendar" on a real interview: does it open Google Calendar with the right time (your phone's time zone)?
- [ ] The day chips cover two weeks. Is that enough, or do you need a date picker?
- [ ] iPhone: the outcome question shows four buttons (Android shows a list).

## Phase 5: web page

- [ ] Open https://178.104.31.144:3443/network (or the building icon in the dock). Do the three tabs show your data, and is anything missing you'd want in the browser?

## Found along the way (not fixed)

- NitroUI 0.4 on Android: one-line labels are laid out too narrow ("Rea…", "A recruiter reached o…"). Chips, badges and buttons work around it with a minimum width (`apps/mobile/src/ui/oneLine.ts`); other one-line texts may still be cut.
- NitroUI 0.4 on Android: `TextInput` text is always black, and there's no color prop.
- New SVG tab icons need a new app build on Android (the dev server doesn't deliver them).
- The phone locks after the 10-minute test timeout during long runs; `px.py start` unlocks it again.

- The Sheets import skips a sheet row that has no job URL whenever *any* job at the same company already exists (`importJobsFromSheet` in `apps/web/src/lib/sheets.server.ts`). Two different roles at one company without URLs → only the first is imported.
