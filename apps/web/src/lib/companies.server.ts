import { db, schema } from '@job-app-bot/db'
import { and, eq, isNull, isNotNull, ne } from 'drizzle-orm'
import { companyNameKey, isKnownAgency } from '@job-app-bot/shared/companies'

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
