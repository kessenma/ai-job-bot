This app is a job bot application bot meant to automate searching for, scraping job descriptions, saving to google sheets + a local sqlite db, and ultimately applying to jobs. there are a lot of other features the app has like embedding cover letters and CV's to assist with using an LLM to craft cover letters on demand for jobs and fill out questionaires on job forms.

## Layout

- `apps/web` — TanStack Start web app and the only backend. Deployed with `docker-compose.web.yml`.
- `apps/mobile` — NitroUI phone app (iOS, Android). A standalone Bun project, outside the pnpm and Bun workspaces. See `apps/mobile/AGENTS.md`.
- `apps/playwright`, `apps/llm`, `apps/jobspy` — services the web app calls over the Docker network.
- `packages/db`, `packages/shared` — database schema and shared types.

## Sign-in

- Every server function checks the caller's own session (`apps/web/src/lib/auth-middleware.ts`). Only sign-in functions are public; add new public ones to `PUBLIC_SERVER_FNS` on purpose.
- Browsers use the `jab_session` cookie. Phones use a device token (`Authorization: Bearer`). Both are rows in `auth_sessions`, stored hashed.
- Phones on a server without a domain pair with a one-time link and a pinned self-signed certificate (`HTTPS_PORT`, `apps/web/tls.ts`, `apps/mobile/Modules/PinnedFetch`). See `docs/mobile-pairing.md`.

## Phone API

- The phone calls `POST /api/mobile/fn/<name>` and `POST /api/mobile/task/<name>`. Only functions listed in `apps/web/src/lib/mobile-api.server.ts` are reachable.
- To give the phone a new feature, add the existing server function to `MOBILE_FUNCTIONS` (fast) or `MOBILE_TASKS` (slow work the phone polls), then call it from `apps/mobile/src/api/`.
- Plan and status: `docs/mobile-app-plan.md`. Testing notes: `docs/mobile-app-testing.md`.

## Job sources

- Job searches go through `apps/web/src/lib/sources/` (one file per source, registry in `index.ts`). Arbeitsagentur, Arbeitnow and Himalayas are on by default; JobSpy (Indeed, LinkedIn, …) is listed as scraped.
- Feed sources (Arbeitnow, watched companies) are polled into `job_feed_items` when they're stale, not on a timer.
- Plan: `docs/job-hunt-plan.md`. Research and terms of each source: `docs/job-sources.md`. Testing: `docs/job-hunt-testing.md`.
- Test on Kyle's Pixel with `scripts/pixel/px.py` against `scripts/mobile-e2e/dev-server.sh` (fake sources from `fake_services.py`).

