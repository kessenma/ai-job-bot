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

## Found along the way (not fixed)

- The Sheets import skips a sheet row that has no job URL whenever *any* job at the same company already exists (`importJobsFromSheet` in `apps/web/src/lib/sheets.server.ts`). Two different roles at one company without URLs → only the first is imported.
