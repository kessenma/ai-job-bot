# Job hunt plan: German sources, companies, recruiters, interviews

Status: plan only. Written 9 Dec 2026. Source research is in `docs/job-sources.md`.

## Goal

Find German jobs from free, allowed sources instead of scraping LinkedIn. Track the companies I care about, the recruiters who contact me (even when they won't name the client), and my interviews. All of it from the phone, built and tested on the Pixel.

## Outcome we want

- A search across BA Jobsuche, Arbeitnow and Himalayas (remote, DE), with useful German details shown at a glance: salary range, agency or not, fixed-term or permanent, home office, ad language.
- A company watchlist. Watched companies' career pages (Personio, Greenhouse, Lever…) are checked daily, and new openings show up in the app.
- Recruiters as contacts, with the roles they pitched. A role can have an **undisclosed client** with hints; once the name comes out, link it to the real company.
- Interviews per job: stage, time, who, notes, outcome. Upcoming ones show at the top of Jobs.
- Gmail and Sheets keep working, but nothing new depends on them until the Google Cloud project is set up.

## Non-goals

- New LinkedIn automation. JobSpy stays available as an opt-in "scraped" source.
- Push notifications (needs APNs/FCM). An in-app badge is enough for now.
- A calendar integration beyond sharing an `.ics` file.
- Syncing the new data (companies, contacts, interviews) to Google Sheets.
- Paid sources. They are optional later, see `docs/job-sources.md`.

## Findings that shape the plan

| # | Finding | Where | Consequence |
|---|---|---|---|
| F1 | BA v6 search returns `ergebnisliste`, not `stellenangebote` as the community docs say. Each ad has `firma`, `stellenangebotsTitel`, `gehaltsspanneVon/Bis`, `homeofficemoeglich`, `vertragsdauer` (+ `befristungInMonaten`), `externeURL`, `stellenlokationen`, `referenznummer`. | live call 9 Dec, `X-API-Key: jobboerse-jobsuche` | Salary, home office and fixed-term badges come for free. Write the parser against real responses, not the OpenAPI file. |
| F2 | BA facets include `zeitarbeit` and `pav` (private placement agency). A "React Native" search had 4 temp-agency and 3 agency ads out of 34, e.g. Hays, FERCHAU, DIS AG. | same call | We can tag agency ads, and filter them out (`zeitarbeit=false` is documented; `pav` as a query param is **unverified**). |
| F3 | The tracker is one row per job (`jobs`), with recruiter fields as text columns (`recruiterLinkedin`, `recruiterEmail`, `recruiterPhone`) and `company` as text. There are no tables for companies, contacts or interviews. | `packages/db/src/schema.ts` | New tables, linked from `jobs` by nullable ids. `jobs.company` stays text so the Sheets import keeps working. |
| F4 | "Interview" is only a word in `applicationStatus`, found by the email scanner. | `job-filters.ts`, `gmail.server.ts` | Interviews need their own table; the status stays for compatibility. |
| F5 | The email classifier only knows English keywords (no "Absage", "leider", "Einladung zum Vorstellungsgespräch"). | `packages/shared/src/email-classifier.ts` | German replies are missed. Fix this in the Gmail phase. |
| F6 | Each table exists 3 times: `schema.ts` + `migrate.ts` (SQLite), `schema-pg.ts` + `migrate-pg.ts` (Postgres), and the inline `CREATE TABLE`s in `drivers/bun-sqlite.ts` (20 of them). | `packages/db/src` | Every new table touches all three. |
| F7 | The job sources registry, feed table and dedupe rules are already sketched. | `docs/job-sources.md` → Integration sketch | Phase 1 follows that sketch. |
| F8 | EU Blue Card minimum salary in 2026 is €50,700, or €45,934.20 for IT specialists, shortage occupations and recent graduates. | make-it-in-germany.com, "as of 2026" | A "Blue Card salary" badge is possible when an ad gives a salary. Only useful if I need a visa: see Q1. |
| F9 | Phone tabs today: Jobs, Search, Apply, Sheets, Settings. NitroUI shows at most 5 tabs comfortably. | `apps/mobile/src/App.tsx` | Sheets moves into Settings to make room for Companies. |

## Decisions

- **D1. Companies are first-class.** A `companies` table, with `jobs.company_id` nullable. Both employers and agencies are companies (`kind`), so "Hays" and "go-e Labs" live in the same list.
- **D2. A recruiter is a contact, not a company.** `contacts.company_id` is where they work (an agency, or in-house HR at the employer).
- **D3. Undisclosed client = a job with no employer yet.** `jobs.company_id` is null, `jobs.via_company_id` is the agency, and `jobs.client_hint` holds what they did say ("fintech, ~200 people, Munich"). Revealing the client sets `company_id` and keeps the agency link. This is why `jobs.company` (text) shows "Client of Hays" until then.
- **D4. One timeline per job.** A `job_events` table (outreach, applied, interview, offer, rejection, note, email) drives the job's history screen. Interviews get their own table (`interviews`) because they have a time, stage and outcome, and they also write an event.
- **D5. Sources behind one seam** (`apps/web/src/lib/sources/`), as sketched in `docs/job-sources.md`. JobSpy moves behind it unchanged in Phase 0.
- **D6. The phone stays a thin client.** New features are server functions listed in `MOBILE_FUNCTIONS`/`MOBILE_TASKS`. The web app gets simple list views later (Phase 5), since the phone is where I use this.
- **D7. Test on the Pixel against a local server first**, then deploy and check once on production. The Pixel is my real phone: install only Job Bot, never touch other apps' data, lock it again after.

## Data model

New tables (SQLite and Postgres, plus the inline driver migrations, see F6):

| Table | Columns | Notes |
|---|---|---|
| `companies` | id, name, name_key (normalised: lowercase, no GmbH/AG/SE/(m/w/d)), kind (`employer` \| `agency`), website, careers_url, ats_platform, ats_slug, city, notes, watched (bool), last_checked_at, created_at, updated_at | `name_key` unique. Agencies come from F2 or by hand. |
| `contacts` | id, name, company_id, role (`agency_recruiter` \| `inhouse_recruiter` \| `hiring_manager` \| `other`), email, phone, linkedin_url, xing_url, notes, last_contact_at, follow_up_at, created_at | Xing matters in Germany; no API, just a link. |
| `interviews` | id, job_id, stage (`screen` \| `technical` \| `take_home` \| `team` \| `final` \| `trial_day` \| `other`), starts_at, duration_min, format (`video` \| `phone` \| `onsite`), location_or_link, contact_ids (JSON), prep_notes, outcome (`pending` \| `passed` \| `rejected` \| `withdrew`), outcome_notes, created_at | `trial_day` = Probearbeit. |
| `job_events` | id, job_id, contact_id, type, at, notes, source (`manual` \| `gmail` \| `system`) | Timeline. |
| `job_feed_items` | as in `docs/job-sources.md` | Polled sources and watched companies. |

New columns on `jobs`: `company_id`, `via_company_id`, `contact_id`, `client_hint`, `salary_min`, `salary_max`, `salary_currency`, `employment_type` (`permanent` \| `fixed_term`), `fixed_term_months`, `home_office` (`yes` \| `no` \| `hybrid` \| null), `ad_language` (`de` \| `en`), `source_ref` (e.g. BA `referenznummer`).

Side lists to check for each new table: the `clear-db` script (`scripts/clear-db.mjs`), the migrate check (`scripts/migrate-check.mjs`), the Postgres driver, and the Settings "clear data" paths.

## Phone UX

Tabs become **Jobs · Find · Companies · Apply · Settings**. Sheets and Email scan move under Settings.

### Find (was Search)

```
┌ Find ─────────────────────────────┐
│ [ React Native          ] [Search]│
│ Germany ▾   Berlin ▾  + 50 km      │
│ (Arbeitsagentur)(Arbeitnow)(Remote)│  ← source chips, from the server
│ (Hide agencies) (English ads only) │
│ ── New at watched companies (3) ─ │  ← feed, tap to see
│ React Native Engineer (m/f/d)      │
│ go-e Labs · Berlin                 │
│ €70–75k · permanent · Blue Card ✓  │  ← badges
│ via Arbeitsagentur        [Add] [↗]│
│ Senior RN Engineer                 │
│ Hays (agency) · Köln               │
│ fixed-term 18 mo · client unknown  │
│ via Arbeitsagentur        [Add] [↗]│
└────────────────────────────────────┘
```

- Search runs German and English terms on German sources ("Entwickler" and "Developer") and merges the results.
- Titles are shown without "(m/w/d)".
- "Add" on an agency ad creates the job with the agency as `via_company_id`, client unknown.
- The ↗ button opens the ad. The source name is always shown, because several sources require attribution.

### Companies

```
┌ Companies ────────────────────────┐
│ (Watching) (Agencies) (All)        │
│ go-e Labs        Personio · 3 open │
│ dmTECH           Greenhouse · 1 new│
│ Hays             agency · 2 roles  │
│ [+ Add company]                    │
└────────────────────────────────────┘
```

- **Add company**: type a name or paste a careers URL. If the URL is a known ATS (`classifyATS`), set the platform and slug and offer "Watch". Otherwise save it without watching.
- **Company screen**: open roles (from its feed), tracked jobs, contacts there, notes, Watch on/off.
- **Agency screen**: recruiters at the agency and the roles they pitched, grouped as "client known" and "client unknown".

### Recruiters (inside Companies, and from a job)

- **Log outreach** (button on the Jobs tab and on an agency):
  1. Who: pick or create a contact (name, agency, LinkedIn/Xing link, email).
  2. The role: title, city or remote, salary if given.
  3. Client: "Known" (pick a company) or "Not told yet" (a free-text hint).
  4. Saves a job (status "Recruiter pitch") plus an `outreach` event.
- **Reveal client** on a job: pick or create the company. If a tracked job at that company has a similar title, offer to merge, because two recruiters often pitch the same role.
- **Contact screen**: roles pitched, last contact, a follow-up date ("remind me in 5 days"), shown under Jobs → Follow-ups.
- Later, if Google is set up: "Paste the message" lets the local LLM fill in name, agency, role, salary and client hints from a LinkedIn or Xing message.

### Interviews (inside a job, plus Jobs → Upcoming)

```
┌ Jobs ─────────────────────────────┐
│ Upcoming                           │
│ Thu 11 Dec 10:00  go-e Labs        │
│   Technical · video · 60 min       │
│ Follow-ups                         │
│ Anna (Hays) · pitched 4 Dec        │
│ ── All jobs ───────────────────── │
└────────────────────────────────────┘
```

- **Add interview** on a job: stage, date and time, length, format, link or address, who, prep notes. The job's status becomes "Interviewing".
- After the time has passed, the job shows "How did it go?" with passed / rejected / withdrew / still waiting.
- **Share to calendar**: makes an `.ics` file and opens the share sheet.
- The job screen gets a **timeline**: outreach, applied, interviews, offer or rejection, notes.

## Edge cases

| Case | Handling | Phase |
|---|---|---|
| Same job from BA and Arbeitnow | Dedupe by apply URL, then company + title + city (`docs/job-sources.md`). Show "also on". | 1 |
| BA ad's apply link is a third-party board (`externeURL` to get-in-it.de) | Store it as `jobUrl`, BA page as `sourceUrl`. | 1 |
| Agency ad from BA | Tag "agency"; "Add" sets `via_company_id`, client unknown. | 1 |
| Ad without salary | No salary or Blue Card badge. | 1 |
| Two recruiters pitch the same unnamed role | Can't know yet; both stay. On reveal, offer a merge if title and company match. | 3 |
| Recruiter moves to another agency | Edit the contact's company. Old roles keep `via_company_id`. | 3 |
| Client name revealed only after the interview | Reveal works at any status. | 3 |
| Company renames / GmbH vs AG spelling | `name_key` normalises; merge companies by hand (move jobs and contacts). | 2 |
| Watched company switches ATS | The poll fails → show "couldn't check" on the company with the last error. | 2 |
| Watched company has 300 openings | Filter its feed by my search terms and title blocklist (`job_preferences`). | 2 |
| Interview time zone | Store UTC, show in the phone's time zone. | 4 |
| Interview cancelled or moved | Edit; an event records the change. | 4 |
| Sheets import overwrites `jobs` rows | New columns aren't in the sheet. Check the import keeps them (update by id, not delete/insert). | 0 |
| BA rate limits or terms | Personal use, ≤1 request/s, 1 h cache, nothing republished (`docs/job-sources.md`). | 1 |

## Phases

Each phase: server functions + phone screens, tested with an end-to-end script and on the Pixel, then deployed. Web views come in Phase 5.

### Phase 0: groundwork (no visible change)

- [x] Pixel test tooling: `scripts/pixel/px.py` (start/done, install, launch, texts, tap, type, clear, shot, wait). Uses `~/bin/hermes-android unlock/done`.
- [x] Local test server for the Pixel: the **web dev server on 3010** with a scratch `DATA_DIR`, reached through `adb reverse`; the debug app signs in with the password at `http://localhost:3010` (debug builds allow plain HTTP). Pairing over HTTPS was already checked against production, so the Docker image isn't needed for day-to-day tests.
- [x] `apps/web/src/lib/sources/` registry (`types.ts`, `jobspy.ts`, `index.ts`); `searchMultiBoard` calls `searchSources`. JobSpy site ids work as before; failures of one source come back in `errors` instead of failing the search (unless every source failed, as before).
- [x] Tables `companies`, `contacts`, `interviews`, `job_events`, `job_feed_items` and 12 new `jobs` columns, in all five files (F6). `scripts/migrate-check.mjs` passes.
- [x] Company names: `packages/shared/src/companies.ts` (`companyNameKey`, `cleanJobTitle`, `isKnownAgency`), with `bun test` tests.
- [x] Jobs link to companies: `addJobBoardResultToTracker` sets `company_id`; the Sheets import runs `linkJobsToCompanies()` (skips jobs with an agency and no known client).
- [x] Sheets import keeps the new columns: it only inserts new rows and skips existing ones, so nothing is overwritten.
- **Done when:** all existing e2e scripts pass, and the Pixel runs the debug app against the local server. ✅ 9 Dec: e2e_mobile_api 13/13, e2e_tasks 10/10, e2e_search 2/2; Pixel signed in to `http://localhost:3010` and listed the test jobs.

### Phase 1: German sources in Find

- [x] Arbeitsagentur source (`sources/arbeitsagentur.ts`): `was`, `wo`, `umkreis`, `veroeffentlichtseit`; German and English terms ("Developer" ↔ "Entwickler"); agency ads found with the `pav=true` and `zeitarbeit=true` filters (both verified live 9 Dec); "Hide agencies" sends `pav=false&zeitarbeit=false`. Full text from `/pc/v4/jobdetails/{base64(refnr)}` when a job is added without one. 1 h cache, requests one after another.
- [x] Arbeitnow feed (`sources/arbeitnow.ts`): up to 5 pages polled into `job_feed_items` when older than an hour (on search, no timer); postings that disappear are marked expired.
- [x] Himalayas (`sources/himalayas.ts`): `country=DE`, up to 3 pages, expired ads dropped.
- [x] Badges: salary, Blue Card (✓ / ? / below, toggle in Settings), permanent / fixed-term with months, home office / remote, agency, ad language. Titles without (m/w/d), :in, *in.
- [x] Dedupe across sources (apply URL, then company + title + city), "also on"; newest first.
- [x] "Add" keeps description, salary, contract, home office, language and reference; agency ads save the agency (`via_company_id`) and "Client of <agency>" as the company; a `saved` event starts the job's timeline.
- [x] `listJobSources`; Find builds its chips from it. Scraped boards are listed separately; the country picker only shows when one is picked.
- [x] Tab renamed to Find. Sheets moved under Settings.
- **Done when:** ✅ 9 Dec. On the Pixel (fake sources) "React Native" showed Arbeitsagentur, Arbeitnow and Himalayas results with badges, the Northwind ad merged with its Arbeitnow copy, and adding the Himalayas ad saved salary, contract and language. Live check against the real APIs (script, not the phone): Arbeitsagentur 30 results in 0.9 s with 6 agency ads tagged, Himalayas 30, Arbeitnow 5 of ~1,500 polled.

Notes:
- Arbeitnow also lists UK and French jobs; Find shows their location but doesn't hide them.
- Language detection is a word count. BA list entries have no text, so their language comes from the title only and is often unknown.

### Phase 2: companies and watchlist

- [x] Companies tab: Watching / Agencies / All, "Add company" by name or careers link, company screen (careers page, open roles, tracked jobs, people, notes), Watch / Stop watching, Check now, "This is an agency".
- [x] Careers feeds (`sources/ats.ts`): Greenhouse, Lever (incl. EU), Ashby, Personio (XML), Recruitee, SmartRecruiters (paged, max 500), Workable, Teamtailor (RSS). All but Teamtailor checked live on 10 Dec (n26, palantir, ashby, personio, bunq, huggingface, BoschGroup); Teamtailor's RSS is **unverified** (no public board found that answers).
- [x] Watched companies are checked when the daily check is due (on opening Companies or Find, not on a timer). The first check of a company marks everything as seen, so only later openings count as new.
- [x] New openings count when their title matches the keywords (Settings → Job search; default: react native, mobile, app developer, app entwickler, ios, android). "New at watched companies (n)" card in Find, badge on the Companies tab, "N new" on the company row.
- [x] Tracked jobs link to companies by `name_key`. A tracked job whose link is on a known careers platform remembers that board on its company (not watched), so the company screen offers "Watch".
- [x] `mergeCompanies` server function (no phone screen yet).
- **Done when:** ✅ 10 Dec. On the Pixel: added Northwind by its Greenhouse link, watched it (2 open, nothing new), a new posting in the fake feed showed up as "New at watched companies (1)" with a badge on the Companies tab after "Check now", and "Add" saved it linked to Northwind. e2e_companies 18/18.

### Phase 3: recruiters and undisclosed clients

- [x] Contacts: contact screen (follow-up reminder, LinkedIn / Xing / email / phone, roles pitched, notes, "Moved to another agency"), reachable from a job, a company's People and Jobs → follow-ups.
- [x] "A recruiter reached out" (Jobs tab): pick a recent contact or add one (agency recruiter or works at the company), the role, salary, client named or "not told yet" with a hint, notes, reminder. Saves a job with status "Recruiter pitch", an `outreach` event, and the contact's last contact. An in-house recruiter's pitch is linked to their own company.
- [x] "Client named? Add it" on a job: links the employer (same company by another spelling) and offers to merge tracked jobs at that company with a similar title (60% of title words shared). `mergeJobs` moves events, interviews, emails, screenshots, queue items, résumés and errors to the kept job and fills its gaps.
- [x] Follow-ups due within 3 days (or overdue) at the top of Jobs.
- [x] Job screen: company / agency / contact links, status buttons (applied, interviewing, offer, rejected, withdrew) and a timeline from `job_events`, with notes.
- **Done when:** ✅ 10 Dec. On the Pixel: logged Lena Schmidt (Randstad) pitching "React Native Lead" with the client unknown and a hint, the job showed "Client not named yet", naming the client as Northwind Mobile GmbH offered to merge it with the tracked "React Native Engineer" there, and the timeline and contact screen showed the pitch and the reveal. e2e_recruiters 19/19.

### Phase 4: interviews

- [x] Add, edit and cancel interviews on a job: stage (screening call, technical, take-home, team, final, trial day), day chips for the next two weeks plus a time, length, video / phone / on site, link or address, preparation notes. Adding one sets the job to "Interviewing".
- [x] Jobs → upcoming interviews (next 14 days) and "How did it go?" for past ones. Passed / rejected / withdrew, with optional notes; rejected and withdrew update the job's status. Everything lands in the timeline (scheduled, moved, cancelled, outcome).
- [x] Calendar: **"Add to calendar" opens a Google Calendar event link** instead of sharing an `.ics` file. NitroUI 0.4 has no share sheet, and a new native share module wasn't worth it yet. The server also builds the `.ics` text (`getInterviewCalendar`), ready for a share sheet or a web download later.
- [x] Android dialogs with more than three choices show a list (the outcome question has four).
- **Done when:** ✅ 10 Dec. On the Pixel: added a technical interview earlier today, answered "How did it go?" → Passed with a note, added a final interview tomorrow, and it showed at the top of Jobs. e2e_interviews 10/10.

### Phase 5: web views

- [x] One page, `/network` ("Companies" in the dock), with three tabs. Companies: add by name or careers link, watched list with check now / stop / open, other companies and agencies (watch, mark as agency), watch keywords. People: follow-ups due, add a recruiter, list with LinkedIn / Xing / email links. Interviews: upcoming with an `.ics` download, and passed / rejected / withdrew for past ones.
- [x] Logging a recruiter pitch, revealing a client and adding interviews stay phone-only (the phone is where this gets used; D6).
- **Done when:** ✅ 10 Dec. Checked in the browser against the local server: all three tabs render, adding a Greenhouse company from the form works.

### Phase 6: Gmail and Sheets again (after the Google Cloud project)

- [ ] Reconnect Google through the SSH tunnel (`localhost` redirect).
- [ ] German keywords in the email classifier (F5).
- [ ] Recruiter emails become `job_events` and update the contact's last contact.
- [ ] "Paste the message" → LLM fills in the outreach form.

## Decisions from Kyle (9 Dec 2026)

All open questions below: **keep the defaults**. Build phase by phase, testing on the Pixel.

## Open questions (answered: defaults kept)

| # | Question | Default |
|---|---|---|
| Q1 | Do you need a visa (EU Blue Card)? | Yes: show the Blue Card salary badge, using the IT threshold (€45,934.20 in 2026). Off in Settings if not. |
| Q2 | Show agency ads? | Yes, tagged "agency", with a "Hide agencies" chip. |
| Q3 | English-language ads only? | No. Show a language badge, with an "English ads only" chip. |
| Q4 | Where are you looking? | Germany-wide plus remote. City and radius are optional in Find. |
| Q5 | Which job titles? | One saved search, "React Native" + "Mobile Developer", in German and English. Editable in Settings. |
| Q6 | How often to check watched companies? | Daily at 07:00 server time. |
| Q7 | Keep the Apply tab (auto-apply queue)? | Yes, unchanged. |
| Q8 | Test server for the Pixel | Web dev server on 3010 via `adb reverse`, debug app with password sign-in (decided in Phase 0). |

## Rules for agents working on this

- One phase per branch, merged and deployed before the next. Update the Tracking table and "Next task" at the end of each phase.
- New tables and columns go in all three places (F6). Run `scripts/migrate-check.mjs`.
- Every new server function the phone uses goes in `MOBILE_FUNCTIONS` or `MOBILE_TASKS`. Check the guard with `scripts/mobile-e2e/prod_guard_check.py`.
- Add each phase's end-to-end script to `scripts/mobile-e2e/`, and rerun all of them after every phase.
- Pixel: `~/bin/hermes-android unlock` before, `done` after; only the Job Bot app.
- New edge cases go in the table above, in the same PR.
- Wording in the app: short, plain, sentence case.

## Tracking

| Phase | Status |
|---|---|
| 0 — Groundwork | done (9 Dec) |
| 1 — German sources | done (9 Dec) |
| 2 — Companies and watchlist | done (10 Dec) |
| 3 — Recruiters | done (10 Dec) |
| 4 — Interviews | done (10 Dec) |
| 5 — Web views | done (10 Dec) |
| 6 — Gmail and Sheets | waiting on the Google Cloud project |

**Next task:** Phase 6, once the Google Cloud project is set up.
