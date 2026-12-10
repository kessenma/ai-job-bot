import { db, schema } from '@job-app-bot/db'
import { and, desc, eq, isNull, like, or } from 'drizzle-orm'
import { cleanJobTitle, isKnownAgency } from '@job-app-bot/shared/companies'
import type { JobSpyResult } from '#/lib/types.ts'
import type { JobSource } from './types.ts'
import { detectAdLanguage, htmlToText } from './util.ts'
import { refreshIfStale, storeFeed, type FeedPosting } from './feeds.ts'

// Arbeitnow: German jobs collected from company career pages. Free public API ("please do not abuse",
// link back appreciated). Search params don't filter reliably, so pages are polled hourly and searched here.
const API = process.env.ARBEITNOW_URL || 'https://www.arbeitnow.com/api/job-board-api'
const MAX_PAGES = Number(process.env.ARBEITNOW_MAX_PAGES || 5)
const SOURCE = 'arbeitnow'

interface ArbeitnowJob {
  slug: string
  company_name: string
  title: string
  description: string
  remote: boolean
  url: string
  tags: string[]
  job_types: string[]
  location: string
  created_at: number
}

export function toPosting(j: ArbeitnowJob): FeedPosting {
  return {
    externalId: j.slug,
    title: j.title,
    company: j.company_name,
    location: j.location,
    remote: j.remote,
    url: j.url,
    applyUrl: null,
    description: htmlToText(j.description),
    employmentType: j.job_types.some((t) => /permanent|festanstellung/i.test(t)) ? 'permanent' : j.job_types.some((t) => /temporary|befristet|contract/i.test(t)) ? 'fixed_term' : null,
    tags: [...j.tags, ...j.job_types],
    postedAt: new Date(j.created_at * 1000).toISOString(),
  }
}

export async function pollArbeitnow(base = API): Promise<{ added: number; expired: number }> {
  const postings: FeedPosting[] = []
  let url: string | null = `${base}?page=1`
  for (let page = 1; url && page <= MAX_PAGES; page++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000), headers: { Accept: 'application/json' } })
    if (!res.ok) throw new Error(`Arbeitnow: ${res.status} ${res.statusText}`)
    const body = (await res.json()) as { data: ArbeitnowJob[]; links?: { next?: string | null } }
    postings.push(...body.data.map(toPosting))
    url = body.links?.next ?? null
  }
  return storeFeed(SOURCE, postings)
}

type FeedRow = typeof schema.jobFeedItems.$inferSelect

export function feedRowToResult(row: FeedRow, source: string): JobSpyResult {
  return {
    title: cleanJobTitle(row.title),
    company: row.company ?? 'Unknown',
    location: row.remote ? `${row.location ?? ''} (remote)`.trim() : (row.location ?? ''),
    jobUrl: row.applyUrl || row.url || '',
    applyUrl: row.applyUrl,
    sourceUrl: row.url,
    site: source,
    source,
    sourceRef: row.externalId,
    datePosted: row.postedAt?.slice(0, 10) ?? null,
    description: row.description,
    salaryMin: row.salaryMin,
    salaryMax: row.salaryMax,
    salaryCurrency: row.salaryCurrency,
    salaryInterval: row.salaryMin != null ? 'yearly' : null,
    jobType: null,
    isRemote: row.remote ?? null,
    agency: isKnownAgency(row.company ?? ''),
    employmentType: (row.employmentType as JobSpyResult['employmentType']) ?? null,
    fixedTermMonths: null,
    homeOffice: row.remote ? 'yes' : null,
    adLanguage: detectAdLanguage(row.title, row.description),
  }
}

export const arbeitnow: JobSource = {
  id: SOURCE,
  label: 'Arbeitnow',
  group: 'germany',
  kind: 'feed',
  defaultOn: true,
  async search(q) {
    await refreshIfStale(SOURCE, 60 * 60 * 1000, () => pollArbeitnow())
    const phrase = `%${q.term.trim()}%`
    const rows = await db
      .select()
      .from(schema.jobFeedItems)
      .where(
        and(
          eq(schema.jobFeedItems.source, SOURCE),
          isNull(schema.jobFeedItems.expiredAt),
          or(like(schema.jobFeedItems.title, phrase), like(schema.jobFeedItems.tags, phrase), like(schema.jobFeedItems.description, phrase)),
          q.location ? or(like(schema.jobFeedItems.location, `%${q.location}%`), eq(schema.jobFeedItems.remote, true)) : undefined,
          q.remote ? eq(schema.jobFeedItems.remote, true) : undefined,
        ),
      )
      .orderBy(desc(schema.jobFeedItems.postedAt))
      .limit(200)
    // Title matches first, then matches in tags or text.
    const t = q.term.trim().toLowerCase()
    rows.sort((a, b) => Number(b.title.toLowerCase().includes(t)) - Number(a.title.toLowerCase().includes(t)))
    return rows.slice(0, q.limit).map((r) => feedRowToResult(r, SOURCE))
  },
}
