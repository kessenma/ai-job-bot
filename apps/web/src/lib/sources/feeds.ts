import { db, schema } from '@job-app-bot/db'
import { and, eq, isNull, lt, sql } from 'drizzle-orm'
import { getConfigValue, setConfigValue } from '../config.server.ts'

/** One posting as a feed reports it, before it is stored in job_feed_items. */
export interface FeedPosting {
  externalId: string
  title: string
  company: string | null
  location: string | null
  remote: boolean | null
  url: string | null
  applyUrl: string | null
  description: string | null
  salaryMin?: number | null
  salaryMax?: number | null
  salaryCurrency?: string | null
  employmentType?: string | null
  tags?: string[]
  postedAt: string | null
  companyId?: number | null
}

/**
 * Stores a feed's current postings. New ones are inserted, known ones get last_seen_at, and postings
 * of this source (and company, if given) that are no longer listed are marked expired.
 */
export async function storeFeed(source: string, postings: FeedPosting[], scope: { companyId?: number } = {}): Promise<{ added: number; expired: number }> {
  const now = new Date().toISOString()
  let added = 0
  for (const p of postings) {
    const [row] = await db
      .insert(schema.jobFeedItems)
      .values({
        source,
        externalId: p.externalId,
        companyId: p.companyId ?? scope.companyId ?? null,
        title: p.title,
        company: p.company,
        location: p.location,
        remote: p.remote,
        url: p.url,
        applyUrl: p.applyUrl,
        description: p.description,
        salaryMin: p.salaryMin ?? null,
        salaryMax: p.salaryMax ?? null,
        salaryCurrency: p.salaryCurrency ?? null,
        employmentType: p.employmentType ?? null,
        tags: p.tags ? JSON.stringify(p.tags) : null,
        postedAt: p.postedAt,
        firstSeenAt: now,
        lastSeenAt: now,
      })
      .onConflictDoUpdate({
        target: [schema.jobFeedItems.source, schema.jobFeedItems.externalId],
        set: { lastSeenAt: now, expiredAt: null, title: p.title, description: p.description, applyUrl: p.applyUrl },
      })
      .returning({ firstSeenAt: schema.jobFeedItems.firstSeenAt })
    if (row?.firstSeenAt === now) added++
  }
  const gone = await db
    .update(schema.jobFeedItems)
    .set({ expiredAt: now })
    .where(
      and(
        eq(schema.jobFeedItems.source, source),
        scope.companyId != null ? eq(schema.jobFeedItems.companyId, scope.companyId) : sql`1 = 1`,
        isNull(schema.jobFeedItems.expiredAt),
        lt(schema.jobFeedItems.lastSeenAt, now),
      ),
    )
    .returning({ id: schema.jobFeedItems.id })
  return { added, expired: gone.length }
}

const running = new Map<string, Promise<unknown>>()

/** Runs poll() if the feed wasn't polled within maxAgeMs. Concurrent callers share one run. */
export async function refreshIfStale(key: string, maxAgeMs: number, poll: () => Promise<unknown>): Promise<void> {
  const last = await getConfigValue(`feed_polled_at:${key}`)
  if (last && Date.now() - Date.parse(last) < maxAgeMs) return
  let run = running.get(key)
  if (!run) {
    run = poll()
      .then(() => setConfigValue(`feed_polled_at:${key}`, new Date().toISOString()))
      .finally(() => running.delete(key))
    running.set(key, run)
  }
  await run
}
