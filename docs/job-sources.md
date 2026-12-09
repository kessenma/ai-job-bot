# Job sources (replacing LinkedIn scraping)

Checked 9 Dec 2026 against each provider's own docs/pricing/terms pages, plus a live `curl` where noted. Prices and terms change, so check again before paying. Items marked **(unverified)** I couldn't confirm on an official page.

## Goal

- Get job ads for Germany/EU plus remote roles, in English and German, without scraping LinkedIn (account risk, ToS) and with less reliance on JobSpy scraping.
- Each ad needs what the app already uses: title, company, location, url, description, date, site (`JobSpyResult` in `packages/shared/src/types.ts`).
- Personal use: a few hundred to a few thousand searches a month, and a small budget.

## Recommendation

Starter set, all free:

1. **Bundesagentur für Arbeit Jobsuche**: the largest German job database, with full descriptions and German-language ads. It's a grey zone (see notes), so keep it to personal use at low volume.
2. **Arbeitnow API**: Germany-focused jobs pulled from ATSs (Greenhouse, SmartRecruiters, Join, Teamtailor, Recruitee…), many in English, with full descriptions and a `visa_sponsorship` flag.
3. **Himalayas API**: remote jobs with a `country=DE` filter, full description and `applicationLink`. A free key allows 10k requests a day.
4. **ATS company watchlist** (Greenhouse, Lever, Ashby, SmartRecruiters, Personio, Recruitee, Workable, Teamtailor): official public feeds per company. These have the best data (direct apply URL, full text) and are clearly allowed.
5. Optional, paid: **JSearch Pro ($25/mo, 10k requests)** for broad coverage (Google for Jobs, which includes LinkedIn/Indeed/StepStone copies). It's scraped data, so treat it as a JobSpy replacement, not as "licensed". If you want to stay strictly licensed, use **Adzuna** instead, which explicitly allows personal job search (paid plan, price only visible after login; snippets only).

**Monthly cost: $0 for 1–4, about $25 with JSearch.** Everything else on the list costs more for the same reach or adds little.

## Comparison

| Source | Coverage | Full description | Apply URL | Auth | Limits | Cost at ~1–3k req/mo | Data origin | Effort |
|---|---|---|---|---|---|---|---|---|
| BA Jobsuche | DE (huge), German | yes (detail call) | BA page; `externeUrl` sometimes | fixed header `X-API-Key: jobboerse-jobsuche` | none published | free | official BA DB, unofficial API use | S |
| EURES | EU | – | – | partners only | – | not available | – | – |
| Arbeitnow | DE (some UK, remote) | yes (HTML) | Arbeitnow page | none | "don't abuse"; 300 per page, hourly | free (personal) | ATS feeds | S |
| Adzuna | DE, AT, NL, FR, IT, ES, PL, BE, CH, GB, US… (19) | snippet only | Adzuna redirect | app_id + key | 5k/mo, 500/day on "API Access" | paid, price after login (unverified) | own aggregator, licensed | S |
| Jooble | per-country key (DE exists) | snippet only | Jooble link | key via form | 100/day per key | free | own aggregator | S |
| Himalayas | remote; country filter | yes (HTML) | `applicationLink` | none, or free key | 60/min, 10k/day with key | free | own board | S |
| Remotive | remote | yes (HTML) | Remotive page | none | ≤4 calls/day advised; jobs 24 h delayed | free | own board | S |
| RemoteOK | remote | yes | RemoteOK page | none | none published | free | own board | S |
| We Work Remotely | remote | yes (RSS) | WWR page | none | none published | free | own board | S |
| Working Nomads | remote, ~40 newest jobs | yes | WN page | none | none published | free | own board | S |
| USAJobs | US gov only | yes | yes | key | – | free | official | skip |
| Greenhouse / Lever / Ashby | per company | yes | yes, direct | none | none published | free | official ATS | S per ATS |
| SmartRecruiters / Personio / Recruitee | per company (Personio and Recruitee common in DE) | yes | yes | none (tested) | none published | free | official ATS | S per ATS |
| Workable / Teamtailor | per company | yes | yes | none (tested) | none published | free | public widget / RSS | S |
| Join.com | per company | – | – | company token | 600/min | not public | – | skip (use Arbeitnow) |
| JSearch (OpenWeb Ninja / RapidAPI) | global incl. DE via Google for Jobs | yes | yes (+ `apply_options`) | key | Pro 10k/mo, 5 rps | $25/mo | **scraped** | S |
| SerpApi Google Jobs | global via Google for Jobs | yes | yes (unverified field) | key | Starter 1k/mo | $25/mo (1k), $75/mo (5k) | **scraped** (Legal Shield only from $150/mo) | S |
| Fantastic.jobs | 300k career sites, 60 ATS, + LinkedIn | yes | yes | key | 2.5k requests on 5k plan | $45/mo (5k jobs) | **crawled/scraped** | S |
| Techmap (jobdatafeeds) | 250 countries, DE strong | yes | yes | RapidAPI key | 10 jobs per request | free 100 req; $29/mo for 3k req | **crawled/scraped** (incl. LinkedIn, BA, EURES) | S |
| TheirStack | global | yes | yes | key | 4 rps | $19/mo for 1,500 *jobs* (billed per job) | **scraped** (career sites, ATS, job boards) | S |
| Coresignal | global | yes | yes | key | 5 rps | $49/mo for 2,500 credits (1 per job) | **scraped** ("public web sources") | M |
| LinkedIn Job APIs | – | – | – | approved partners only | – | not available | – | – |

## Notes per source

**Free / official**

- **BA Jobsuche**: search `GET https://rest.arbeitsagentur.de/jobboerse/jobsuche-service/pc/v6/jobs?was=…&wo=…&umkreis=…&veroeffentlichtseit=…&arbeitszeit=ho` (`ho` = home office), then details at `/pc/v4/jobdetails/{base64(refnr)}`. Live test today: v6 search worked, v4 search returned 403. Docs: https://jobsuche.api.bund.dev/, https://github.com/bundesAPI/jobsuche-api (community docs, not BA). The BA terms forbid "robots, web spiders or similar technologies" and using interfaces "contrary to the BA's intended purpose… for data collection" (https://www.arbeitsagentur.de/en/terms-of-use §2a(3)). A job seeker searching for themself is close to the intended purpose, but this is not open data. So: personal use, low rate, no republishing.
- **EURES**: not usable. The portal says only recognised EURES partner organisations may extract data via its API, and screen scraping is not allowed (https://europa.eu/eures/portal/jv-se/home, footer). Apify "EURES APIs" are scrapers. Most EURES DE jobs come from the BA anyway.
- **Arbeitnow**: `GET https://www.arbeitnow.com/api/job-board-api?page=N` (https://www.arbeitnow.com/blog/job-board-api). In my test, `search`/`remote` params didn't filter reliably, so pull pages hourly and filter locally. Terms in the response: free, "please do not abuse", link back appreciated, commercial use means proposing a monthly fee. Also aggregates Join.com jobs.
- **Adzuna**: terms allow "personal job search" and require an "Adzuna" label (≥116×23 px, linked) on each displayed ad. The free key is now "for evaluating" (25 test calls), and "API Access" (5k/mo, 500/day) needs a card, with the price shown only in the account (https://developer.adzuna.com/docs/terms_of_service, https://developer.adzuna.com/signup/success). Returns only a description snippet plus a `redirect_url` (https://developer.adzuna.com/docs/search). Commercial use needs a licence. Older third-party pages still list 25/min, 250/day free; that looks outdated.
- **Jooble**: key by form per country domain (de.jooble.org/api/about). Free 100 requests/day per key, returns `snippet` + Jooble `link` (https://jooblehelpcenter.freshdesk.com/en/support/solutions/articles/60001448238-rest-api-documentation). Meant for webmasters publishing results. Personal-use terms **(unverified)**. Low value because there's no full description.
- **Himalayas**: `GET https://himalayas.app/jobs/api/search?q=react%20native&country=DE` (38 hits today). Fields include `description`, `applicationLink`, `locationRestrictions`, `expiryDate`. Terms: use `applicationLink` unchanged, link to Himalayas as source, don't pass jobs on to other boards, remove expired jobs (https://himalayas.app/api).
- **Remotive**: `GET https://remotive.com/api/remote-jobs?search=…`. Link back and name Remotive. Max ~4 calls/day (more than 2/min gets blocked). Jobs are delayed 24 h (https://github.com/remotive-com/remote-jobs-api, https://remotive.com/remote-jobs/api).
- **RemoteOK**: `GET https://remoteok.com/api` returns the full feed. Terms (in the response): link back with follow and name Remote OK, don't use the logo.
- **We Work Remotely**: RSS feed, e.g. `/categories/remote-programming-jobs.rss` (25 items today). The only ask is attribution links back (https://weworkremotely.com/remote-job-rss-feed).
- **Working Nomads**: `GET https://www.workingnomads.com/api/exposed_jobs/`, a small list of the newest jobs with no filter. Terms **(unverified)**: no official API terms page found.
- **USAJobs**: US federal jobs only (https://developer.usajobs.gov/). Not useful here.
- **LinkedIn**: the Job Posting API is for approved partners (ATSs, job distributors) only, and LinkedIn is "not accepting new partnerships" (https://learn.microsoft.com/en-us/linkedin/talent/job-postings/api/overview). It posts jobs *to* LinkedIn and isn't a search API anyway.

**ATS public job boards** (official, free, per company; all endpoints tested with `curl` today)

| ATS | Endpoint | Docs |
|---|---|---|
| Greenhouse | `boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true` | https://developers.greenhouse.io/job-board.html |
| Lever | `api.lever.co/v0/postings/{site}?mode=json` (EU: `api.eu.lever.co`) | https://github.com/lever/postings-api |
| Ashby | `api.ashbyhq.com/posting-api/job-board/{name}?includeCompensation=true` | https://developers.ashbyhq.com/docs/public-job-posting-api |
| SmartRecruiters | `api.smartrecruiters.com/v1/companies/{id}/postings` (keyless in test; docs now mention API key/OAuth, mainly for internal postings) | https://developers.smartrecruiters.com/docs/posting-api |
| Personio | `{company}.jobs.personio.de/xml` | https://developer.personio.de/docs/retrieving-open-job-positions |
| Recruitee | `{company}.recruitee.com/api/offers/` | https://docs.recruitee.com/reference/offers |
| Workable | `apply.workable.com/api/v1/widget/accounts/{sub}` (widget endpoint, not in Workable's own docs) | **(unverified officially)** |
| Teamtailor | `{company}.teamtailor.com/jobs.rss` (official JSON API needs the company's key) | https://docs.teamtailor.com/ |
| Join.com | official API needs the company's token, so no public read | https://docs.join.com/reference/listjobs |

- You need the company's board slug. Ways to find slugs:
  - Read them from apply URLs you already collect: `classifyATS()` in `packages/shared` already detects the ATS.
  - Get them from Arbeitnow/Himalayas results.
  - Use community lists, e.g. https://github.com/gilmetdinov/ats-job-boards.
  - Search with `site:jobs.personio.de "React Native"`.
- Aggregators of these feeds: Arbeitnow (free, DE), Fantastic.jobs and TheirStack (paid).

**Paid aggregators** (all of these scrape/crawl to some degree; none is a publisher-licensed feed like Adzuna)

- **JSearch**: Free 200 req/mo, Pro $25/mo for 10k, PAYG $0.005/request. Returns full `job_description`, `job_apply_link`, `apply_options`, salary, `job_is_remote`. It says itself that it uses "advanced scraping technology" on Google for Jobs (https://www.openwebninja.com/api/jsearch). DE coverage not tested.
- **SerpApi Google Jobs**: Free 250/mo, Starter $25 for 1k, Developer $75 for 5k. "U.S. Legal Shield" only from Production ($150) (https://serpapi.com/pricing, https://serpapi.com/google-jobs-api). Same Google for Jobs data as JSearch, at a higher price per call.
- **Fantastic.jobs**: Starter-5k $45/mo (5k jobs, 2,500 requests), 14-day trial with 500 jobs. Crawls 300k career sites plus "9M+ LinkedIn, Wellfound, YC jobs" (https://fantastic.jobs/api). The cleanest ATS-direct data, but more than needed.
- **Techmap / jobdatafeeds**: Jobs API on RapidAPI: free 100 req (1,000 jobs), Pro $29/mo for 3k requests. Germany data feed $699/mo. Display and storage allowed, reselling not. Sources: "crawlers, ATS pages, employment offices, LinkedIn & more" (https://jobdatafeeds.com/pricing).
- **TheirStack**: $19/mo for 1,500 credits, where 1 credit = 1 job returned, so a search returning 25 jobs costs 25 credits. Data from "career sites, ATSs and job boards" (https://theirstack.com/en/pricing). Built for sales intel, not job search.
- **Coresignal**: Mini $49/mo for 2,500 credits, 1 credit per job posting (https://coresignal.com/pricing/). B2B data vendor, not a good fit.

## Integration sketch (this repo)

Where a source plugs in:

- Add `apps/web/src/lib/sources/` with one file per source and a registry:
  ```ts
  interface JobSource {
    id: string; label: string; group: 'germany' | 'remote' | 'companies' | 'paid'
    kind: 'query' | 'feed'          // live API call vs. polled feed
    needsKey?: string               // env var name, e.g. JSEARCH_API_KEY
    search(q: { term: string; location?: string; remote?: boolean; country?: string; limit: number }): Promise<JobSpyResult[]>
  }
  ```
- `searchMultiBoard` (`apps/web/src/lib/jobspy.api.ts`) splits `sites`:
  - JobSpy ids (`indeed`, `linkedin`, …) go to the JobSpy service as today.
  - The others go to the registry.
  - Use `Promise.allSettled` with a timeout per source, and return `errors: { [source]: message }` so one failing source doesn't fail the whole search. It's already a phone task (`MOBILE_TASKS`), so nothing changes there.
- **Query** sources (BA, Himalayas, JSearch, Adzuna) call the API live.
- **Feed** sources (Arbeitnow, Remotive, RemoteOK, WWR, Working Nomads, ATS watchlist):
  - A job on the web server polls them (hourly; Remotive ≤4/day) into a `job_feed_items` table (source, external_id, title, company, location, url, apply_url, description, posted_at, expires_at).
  - `search()` queries that table locally.
  - Feed rows that disappear count as expired.
- Extend `JobSpyResult` with optional `applyUrl`, `sourceUrl` (attribution link) and `alsoOn: string[]`. The phone has its own copy of the types in `apps/mobile/src/lib/shared`.

Dedupe across sources:

1. Key 1: canonical apply URL: lowercase host, drop `utm_*`/tracking params, drop trailing slash. For BA use `refnr`. Aggregator redirect links (Adzuna, Jooble) don't count as apply URLs.
2. Key 2: normalised `company` (strip GmbH/AG/SE/Inc/Ltd) + normalised `title` (strip `(m/w/d)`, `(all genders)`, seniority words optional) + city.
3. On a match, keep one record:
   - Prefer the direct ATS URL (`classifyATS` ≠ unknown), then the longest description.
   - Merge `site` values into `alsoOn`.
4. `addJobBoardResultToTracker` currently dedupes only on an exact `jobUrl`/`sourceUrl`, and **drops the description**. Proposed changes:
   - Also check company + role.
   - Save `applyUrl` as `jobUrl` and the aggregator link as `sourceUrl`.
   - Write the description into `job_descriptions.raw` so it isn't scraped again later.

Phone app Search tab (`apps/mobile/src/screens/SearchScreen.tsx`):

- Site chips are hardcoded (`SITES`). Proposed:
  - Add a `listJobSources` server fn to `MOBILE_FUNCTIONS` and render chips from it. New sources would then show up without a TestFlight build.
  - Group the chips (Germany / Remote / Companies / Paid), with Germany + Remote on by default.
  - Hide sources whose key isn't set.
- The phone never sends `country`, so JobSpy's Indeed/Glassdoor default to `usa`. Add a country picker (default `de`), and send German + English terms to the DE sources (e.g. "React Native Entwickler" and "React Native Developer").
- On each result, show "via {source}" linked to `sourceUrl`; Remotive, RemoteOK, Himalayas, WWR and Adzuna all require attribution. Open `applyUrl` for applying.
- Mark scraped sources (JobSpy, JSearch) with a small "scraped" tag, so it's clear what's what.

## Open questions (with defaults)

1. **Pay for a broad aggregator?** Default: no. Run the free set for 2–3 weeks. If it misses too many relevant ads, add JSearch Pro ($25/mo).
2. **Use BA despite the terms?** Default: yes, for personal use only: ≤1 request/s, cached 1 h, no republishing. Drop it if the app ever becomes public.
3. **What happens to JobSpy and the Playwright LinkedIn scanner?** Default: keep JobSpy as an opt-in "scraped" source. Leave the LinkedIn scanner off by default (account ban risk).
4. **Commercial use?** `docs/mobile-app-commercialization.md` exists. Default: personal only. Arbeitnow, Adzuna, Himalayas, Remotive and BA all have stricter rules for commercial or public apps, so recheck every term before any release beyond Kyle.
5. **Which companies go on the ATS watchlist?** Default: auto-add the ATS boards of companies Kyle saves to the tracker, plus a manual list in Settings.
6. **Languages?** Default: search both German and English terms on DE sources, and English only on remote boards.
