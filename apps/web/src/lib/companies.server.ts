import { db, schema } from '@job-app-bot/db'
import { and, desc, eq, inArray, isNull, isNotNull, ne, or } from 'drizzle-orm'
import { cleanJobTitle, companyNameKey, isKnownAgency } from '@job-app-bot/shared/companies'
import { careersPageUrl, nameFromSlug, parseCareersUrl, type CareersBoard, type WatchPlatform } from '@job-app-bot/shared/careers'
import { getConfigValue, setConfigValue } from './config.server.ts'

export type CompanyKind = 'employer' | 'agency'

/** Finds a company by its normalised name, or creates it. Returns its id. */
export async function findOrCreateCompany(
  name: string,
  opts: { kind?: CompanyKind; careersUrl?: string | null; city?: string | null } = {},
): Promise<number | null> {
  const trimmed = name.trim()
  const nameKey = companyNameKey(trimmed)
  if (!nameKey) return null
  const [existing] = await db
    .select({ id: schema.companies.id, kind: schema.companies.kind })
    .from(schema.companies)
    .where(eq(schema.companies.nameKey, nameKey))
    .limit(1)
  if (existing) {
    // An agency flag from a source (e.g. the Arbeitsagentur) upgrades an existing employer row.
    if (opts.kind === 'agency' && existing.kind !== 'agency') {
      await db.update(schema.companies).set({ kind: 'agency', updatedAt: new Date().toISOString() }).where(eq(schema.companies.id, existing.id))
    }
    return existing.id
  }
  const kind: CompanyKind = opts.kind ?? (isKnownAgency(trimmed) ? 'agency' : 'employer')
  const [row] = await db
    .insert(schema.companies)
    .values({ name: trimmed, nameKey, kind, careersUrl: opts.careersUrl ?? null, city: opts.city ?? null })
    .onConflictDoNothing()
    .returning({ id: schema.companies.id })
  if (row) return row.id
  const [again] = await db.select({ id: schema.companies.id }).from(schema.companies).where(eq(schema.companies.nameKey, nameKey)).limit(1)
  return again?.id ?? null
}

/**
 * Links jobs that only have a company name to a companies row. Jobs that came through an agency
 * with the client still unknown (via_company_id set, company_id empty) are left alone.
 * Safe to run repeatedly; returns how many jobs were linked.
 */
export async function linkJobsToCompanies(): Promise<number> {
  const rows = await db
    .select({ id: schema.jobs.id, company: schema.jobs.company })
    .from(schema.jobs)
    .where(and(isNull(schema.jobs.companyId), isNull(schema.jobs.viaCompanyId), isNotNull(schema.jobs.company), ne(schema.jobs.company, '')))
  let linked = 0
  for (const row of rows) {
    const companyId = await findOrCreateCompany(row.company)
    if (companyId == null) continue
    await db.update(schema.jobs).set({ companyId }).where(eq(schema.jobs.id, row.id))
    linked++
  }
  return linked
}

/** Stores where a company's careers board is, unless one is already known. Doesn't start watching. */
export async function rememberCareersBoard(companyId: number, board: CareersBoard): Promise<void> {
  await db
    .update(schema.companies)
    .set({ atsPlatform: board.platform, atsSlug: board.slug, careersUrl: careersPageUrl(board), updatedAt: new Date().toISOString() })
    .where(and(eq(schema.companies.id, companyId), isNull(schema.companies.atsSlug)))
}

type CompanyRow = typeof schema.companies.$inferSelect

export function boardOf(company: CompanyRow): CareersBoard | null {
  const fromUrl = company.careersUrl ? parseCareersUrl(company.careersUrl) : null
  if (fromUrl) return fromUrl
  if (company.atsPlatform && company.atsSlug) return { platform: company.atsPlatform as WatchPlatform, slug: company.atsSlug }
  return null
}

// --- Keywords that decide which openings at watched companies count as news ---

const DEFAULT_KEYWORDS = ['react native', 'mobile', 'app developer', 'app entwickler', 'ios', 'android']

export async function getWatchKeywords(): Promise<string[]> {
  const raw = await getConfigValue('watch_keywords')
  if (!raw) return DEFAULT_KEYWORDS
  try {
    const list = JSON.parse(raw) as string[]
    return list.length ? list : DEFAULT_KEYWORDS
  } catch {
    return DEFAULT_KEYWORDS
  }
}

export async function setWatchKeywords(keywords: string[]): Promise<string[]> {
  const clean = [...new Set(keywords.map((k) => k.trim().toLowerCase()).filter(Boolean))]
  await setConfigValue('watch_keywords', JSON.stringify(clean))
  return clean.length ? clean : DEFAULT_KEYWORDS
}

export function matchesKeywords(title: string, keywords: string[]): boolean {
  const t = ` ${cleanJobTitle(title).toLowerCase()} `
  return keywords.some((k) => (k.length <= 3 ? new RegExp(`[^a-z]${k}[^a-z]`).test(t) : t.includes(k)))
}

// --- Polling watched companies ---

/** Fetches a company's open roles into job_feed_items. The first check marks everything as seen. */
export async function checkCompany(companyId: number): Promise<{ open: number; added: number; error?: string }> {
  const [company] = await db.select().from(schema.companies).where(eq(schema.companies.id, companyId)).limit(1)
  if (!company) throw new Error('Company not found')
  const board = boardOf(company)
  if (!board) throw new Error('No careers page on a supported platform yet.')
  const now = new Date().toISOString()
  try {
    const { fetchBoard } = await import('./sources/ats.ts')
    const { storeFeed } = await import('./sources/feeds.ts')
    const postings = (await fetchBoard(board)).map((p) => ({ ...p, externalId: `${companyId}:${p.externalId}`, company: company.name, companyId }))
    const { added } = await storeFeed('ats', postings, { companyId })
    if (!company.lastCheckedAt) {
      // Everything on the first check is old news.
      await db.update(schema.jobFeedItems).set({ seenByUser: true }).where(eq(schema.jobFeedItems.companyId, companyId))
    }
    await db.update(schema.companies).set({ lastCheckedAt: now, lastCheckError: null, updatedAt: now }).where(eq(schema.companies.id, companyId))
    return { open: postings.length, added: company.lastCheckedAt ? added : 0 }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await db.update(schema.companies).set({ lastCheckedAt: now, lastCheckError: message, updatedAt: now }).where(eq(schema.companies.id, companyId))
    return { open: 0, added: 0, error: message }
  }
}

/** Checks every watched company, one after another. */
export async function checkWatchedCompanies(): Promise<{ checked: number; added: number; failed: number }> {
  const watched = await db.select({ id: schema.companies.id }).from(schema.companies).where(eq(schema.companies.watched, true))
  let added = 0
  let failed = 0
  for (const c of watched) {
    const r = await checkCompany(c.id)
    added += r.added
    if (r.error) failed++
  }
  return { checked: watched.length, added, failed }
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Starts the daily check if it's due. Doesn't wait for it. */
export function refreshWatchedInBackground(): void {
  import('./sources/feeds.ts')
    .then(({ refreshIfStale }) => refreshIfStale('watched-companies', DAY_MS - 60 * 60 * 1000, checkWatchedCompanies))
    .catch((error) => console.error('Checking watched companies failed:', error))
}

// --- Reading ---

export interface CompanySummary {
  id: number
  name: string
  kind: 'employer' | 'agency'
  watched: boolean
  platform: string | null
  careersUrl: string | null
  openRoles: number
  newRoles: number
  trackedJobs: number
  contacts: number
  lastCheckedAt: string | null
  lastCheckError: string | null
}

export async function listCompanies(filter: 'watching' | 'agencies' | 'all'): Promise<CompanySummary[]> {
  await linkJobsToCompanies()
  const keywords = await getWatchKeywords()
  const where = filter === 'watching' ? eq(schema.companies.watched, true) : filter === 'agencies' ? eq(schema.companies.kind, 'agency') : undefined
  const companies = await db.select().from(schema.companies).where(where).orderBy(schema.companies.name)
  if (!companies.length) return []
  const ids = companies.map((c) => c.id)
  const feed = await db
    .select({ companyId: schema.jobFeedItems.companyId, title: schema.jobFeedItems.title, seen: schema.jobFeedItems.seenByUser })
    .from(schema.jobFeedItems)
    .where(and(inArray(schema.jobFeedItems.companyId, ids), isNull(schema.jobFeedItems.expiredAt)))
  const jobs = await db
    .select({ companyId: schema.jobs.companyId, viaCompanyId: schema.jobs.viaCompanyId })
    .from(schema.jobs)
    .where(or(inArray(schema.jobs.companyId, ids), inArray(schema.jobs.viaCompanyId, ids)))
  const contacts = await db.select({ companyId: schema.contacts.companyId }).from(schema.contacts).where(inArray(schema.contacts.companyId, ids))
  return companies
    .map((c) => {
      const items = feed.filter((f) => f.companyId === c.id)
      return {
        id: c.id,
        name: c.name,
        kind: c.kind as 'employer' | 'agency',
        watched: !!c.watched,
        platform: c.atsPlatform,
        careersUrl: c.careersUrl,
        openRoles: items.length,
        newRoles: items.filter((f) => !f.seen && matchesKeywords(f.title, keywords)).length,
        trackedJobs: jobs.filter((j) => j.companyId === c.id || j.viaCompanyId === c.id).length,
        contacts: contacts.filter((x) => x.companyId === c.id).length,
        lastCheckedAt: c.lastCheckedAt,
        lastCheckError: c.lastCheckError,
      }
    })
    .filter((c) => filter !== 'all' || c.trackedJobs > 0 || c.watched || c.contacts > 0 || c.kind === 'agency' || c.careersUrl)
}

export type FeedItem = typeof schema.jobFeedItems.$inferSelect & { matches: boolean }

export async function getCompany(id: number) {
  const [company] = await db.select().from(schema.companies).where(eq(schema.companies.id, id)).limit(1)
  if (!company) throw new Error('Company not found')
  const keywords = await getWatchKeywords()
  const roles = (await db
    .select()
    .from(schema.jobFeedItems)
    .where(and(eq(schema.jobFeedItems.companyId, id), isNull(schema.jobFeedItems.expiredAt)))
    .orderBy(desc(schema.jobFeedItems.postedAt)))
    .map((r) => ({ ...r, description: null, matches: matchesKeywords(r.title, keywords) }))
    .sort((a, b) => Number(b.matches) - Number(a.matches))
  const jobs = await db
    .select({ id: schema.jobs.id, role: schema.jobs.role, company: schema.jobs.company, applicationStatus: schema.jobs.applicationStatus, companyId: schema.jobs.companyId, viaCompanyId: schema.jobs.viaCompanyId, clientHint: schema.jobs.clientHint })
    .from(schema.jobs)
    .where(or(eq(schema.jobs.companyId, id), eq(schema.jobs.viaCompanyId, id)))
    .orderBy(desc(schema.jobs.createdAt))
  const contacts = await db.select().from(schema.contacts).where(eq(schema.contacts.companyId, id)).orderBy(schema.contacts.name)
  const board = boardOf(company)
  return { company: { ...company, watched: !!company.watched }, board, roles, jobs, contacts }
}

/** Unseen openings at watched companies that match the keywords. Also starts the daily check if due. */
export async function getWatchNews() {
  refreshWatchedInBackground()
  const keywords = await getWatchKeywords()
  const rows = await db
    .select({ item: schema.jobFeedItems, companyName: schema.companies.name })
    .from(schema.jobFeedItems)
    .innerJoin(schema.companies, eq(schema.companies.id, schema.jobFeedItems.companyId))
    .where(and(eq(schema.jobFeedItems.source, 'ats'), eq(schema.jobFeedItems.seenByUser, false), isNull(schema.jobFeedItems.expiredAt), eq(schema.companies.watched, true)))
    .orderBy(desc(schema.jobFeedItems.firstSeenAt))
  const items = rows.filter((r) => matchesKeywords(r.item.title, keywords)).map((r) => ({ ...r.item, description: null, company: r.companyName }))
  return { count: items.length, items: items.slice(0, 50), keywords }
}

// --- Writing ---

/** Adds a company by name or careers URL. A known careers platform fills in the board. */
export async function addCompany(input: string, opts: { watch?: boolean; kind?: CompanyKind } = {}) {
  const text = input.trim()
  if (!text) throw new Error('Enter a company name or a careers page link.')
  const looksLikeUrl = /^https?:\/\/|^[\w-]+(\.[\w-]+)+\//i.test(text) || /\.(de|com|io|co)\b/i.test(text)
  const board = looksLikeUrl ? parseCareersUrl(text) : null
  const name = looksLikeUrl ? (board ? nameFromSlug(board.slug) : new URL(text.startsWith('http') ? text : `https://${text}`).host.replace(/^www\.|^jobs\.|^careers\.|^karriere\./g, '').split('.')[0]!) : text
  const id = await findOrCreateCompany(name, { kind: opts.kind })
  if (id == null) throw new Error('That name is empty after removing GmbH, AG and the like.')
  const now = new Date().toISOString()
  if (board) {
    await db.update(schema.companies).set({ atsPlatform: board.platform, atsSlug: board.slug, careersUrl: careersPageUrl(board), updatedAt: now }).where(eq(schema.companies.id, id))
  } else if (looksLikeUrl) {
    await db.update(schema.companies).set({ careersUrl: text.startsWith('http') ? text : `https://${text}`, updatedAt: now }).where(eq(schema.companies.id, id))
  }
  if (opts.watch && board) await setWatched(id, true)
  return { id, board }
}

export async function setWatched(id: number, watched: boolean) {
  await db.update(schema.companies).set({ watched, updatedAt: new Date().toISOString() }).where(eq(schema.companies.id, id))
  if (watched) return checkCompany(id)
  return { open: 0, added: 0 }
}

export async function updateCompany(id: number, patch: { name?: string; kind?: CompanyKind; careersUrl?: string | null; website?: string | null; notes?: string | null; city?: string | null }) {
  const set: Partial<typeof schema.companies.$inferInsert> = { updatedAt: new Date().toISOString() }
  if (patch.name?.trim()) {
    set.name = patch.name.trim()
    set.nameKey = companyNameKey(patch.name)
  }
  if (patch.kind) set.kind = patch.kind
  if (patch.website !== undefined) set.website = patch.website || null
  if (patch.notes !== undefined) set.notes = patch.notes || null
  if (patch.city !== undefined) set.city = patch.city || null
  if (patch.careersUrl !== undefined) {
    const board = patch.careersUrl ? parseCareersUrl(patch.careersUrl) : null
    set.careersUrl = board ? careersPageUrl(board) : patch.careersUrl || null
    set.atsPlatform = board?.platform ?? null
    set.atsSlug = board?.slug ?? null
    if (!board) set.watched = false
  }
  await db.update(schema.companies).set(set).where(eq(schema.companies.id, id))
}

/** Moves jobs, contacts and openings from one company to another and deletes the first. */
export async function mergeCompanies(fromId: number, intoId: number) {
  if (fromId === intoId) return
  await db.update(schema.jobs).set({ companyId: intoId }).where(eq(schema.jobs.companyId, fromId))
  await db.update(schema.jobs).set({ viaCompanyId: intoId }).where(eq(schema.jobs.viaCompanyId, fromId))
  await db.update(schema.contacts).set({ companyId: intoId }).where(eq(schema.contacts.companyId, fromId))
  await db.update(schema.jobFeedItems).set({ companyId: intoId }).where(eq(schema.jobFeedItems.companyId, fromId))
  await db.delete(schema.companies).where(eq(schema.companies.id, fromId))
}

export async function markFeedSeen(ids: number[] | 'all') {
  await db
    .update(schema.jobFeedItems)
    .set({ seenByUser: true })
    .where(ids === 'all' ? eq(schema.jobFeedItems.source, 'ats') : inArray(schema.jobFeedItems.id, ids.length ? ids : [-1]))
}

/** Saves an opening from a watched company as a tracked job. */
export async function addFeedItemToTracker(id: number) {
  const [item] = await db.select().from(schema.jobFeedItems).where(eq(schema.jobFeedItems.id, id)).limit(1)
  if (!item) throw new Error('That opening is gone.')
  const [company] = item.companyId ? await db.select().from(schema.companies).where(eq(schema.companies.id, item.companyId)).limit(1) : []
  await db.update(schema.jobFeedItems).set({ seenByUser: true }).where(eq(schema.jobFeedItems.id, id))
  const { saveJobResult } = await import('./jobs-add.server.ts')
  return saveJobResult({
    title: cleanJobTitle(item.title),
    company: company?.name ?? item.company ?? 'Unknown',
    companyId: company?.id ?? null,
    jobUrl: item.applyUrl || item.url || '',
    applyUrl: item.applyUrl,
    sourceUrl: item.url,
    location: item.location ?? '',
    site: company?.atsPlatform ?? item.source,
    description: item.description,
    salaryMin: item.salaryMin,
    salaryMax: item.salaryMax,
    salaryCurrency: item.salaryCurrency,
    employmentType: item.employmentType as 'permanent' | 'fixed_term' | null,
    sourceRef: item.externalId,
  })
}

