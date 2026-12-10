import { createServerFn } from '@tanstack/react-start'
import { classifyATS } from '@job-app-bot/shared/ats-classifier'
import { db, schema } from '@job-app-bot/db'
import { eq, or } from 'drizzle-orm'
import { parseLocation } from './location-parser.ts'
import { parseJobDescription } from './description-parser.ts'

export const searchMultiBoard = createServerFn({ method: 'POST' })
  .inputValidator((data: {
    sites: string[]
    searchTerm: string
    location?: string
    distance?: number
    isRemote?: boolean
    jobType?: string
    resultsWanted?: number
    hoursOld?: number
    country?: string
    hideAgencies?: boolean
    englishOnly?: boolean
  }) => data)
  .handler(async ({ data }) => {
    const { searchSources } = await import('./sources/index.ts')
    return searchSources(data.sites, {
      term: data.searchTerm,
      location: data.location,
      distanceKm: data.distance,
      remote: data.isRemote,
      jobType: data.jobType,
      limit: data.resultsWanted ?? 15,
      hoursOld: data.hoursOld,
      country: data.country,
      hideAgencies: data.hideAgencies,
      englishOnly: data.englishOnly,
    })
  })

/** Job sources the app can offer as chips. */
export const listJobSources = createServerFn({ method: 'GET' }).handler(async () => {
  const { listSources } = await import('./sources/index.ts')
  return listSources()
})

export const addJobBoardResultToTracker = createServerFn({ method: 'POST' })
  .inputValidator((data: {
    title: string
    company: string
    jobUrl: string
    location: string
    site: string
    /** The posting text from the search result, kept so the job can be read and scored later. */
    description?: string | null
    // Optional details from the job sources registry (sources/), all kept on the job.
    applyUrl?: string | null
    sourceUrl?: string | null
    sourceRef?: string | null
    salaryMin?: number | null
    salaryMax?: number | null
    salaryCurrency?: string | null
    employmentType?: 'permanent' | 'fixed_term' | null
    fixedTermMonths?: number | null
    homeOffice?: 'yes' | 'no' | 'hybrid' | null
    adLanguage?: 'de' | 'en' | null
    /** The ad is from a recruiting agency: the agency is saved, the employer stays unknown. */
    agency?: boolean
  }) => data)
  .handler(async ({ data }) => {
    const { ensureJobSearchTab, appendToJobSearchTab } = await import('./sheets.server.ts')
    const now = new Date().toISOString()
    const today = now.split('T')[0]
    const jobUrl = data.applyUrl || data.jobUrl
    const sourceUrl = data.sourceUrl || data.jobUrl

    // Check for duplicates
    const existing = await db
      .select({ id: schema.jobs.id })
      .from(schema.jobs)
      .where(or(
        eq(schema.jobs.jobUrl, jobUrl),
        eq(schema.jobs.sourceUrl, jobUrl),
        eq(schema.jobs.jobUrl, sourceUrl),
        eq(schema.jobs.sourceUrl, sourceUrl),
        data.sourceRef ? eq(schema.jobs.sourceRef, data.sourceRef) : undefined,
      ))
      .limit(1)

    if (existing.length > 0) {
      return { ...existing[0], duplicate: true }
    }

    const loc = parseLocation(data.location)
    const { findOrCreateCompany } = await import('./companies.server.ts')
    let companyId: number | null = null
    let viaCompanyId: number | null = null
    let company = data.company
    if (data.agency) {
      viaCompanyId = await findOrCreateCompany(data.company, { kind: 'agency' })
      company = `Client of ${data.company}`
    } else {
      companyId = await findOrCreateCompany(data.company, { city: loc.city || null })
    }

    if (!data.description?.trim() && data.site === 'arbeitsagentur' && data.sourceRef) {
      const { fetchBaDescription } = await import('./sources/arbeitsagentur.ts')
      data.description = await fetchBaDescription(data.sourceRef)
    }

    const [inserted] = await db.insert(schema.jobs).values({
      company,
      companyId,
      viaCompanyId,
      role: data.title,
      jobUrl,
      sourceUrl,
      location: data.location,
      country: loc.country || null,
      state: loc.state || null,
      city: loc.city || null,
      date: today,
      source: data.site,
      atsPlatform: classifyATS(jobUrl),
      activityStatus: 'New',
      applicationStatus: 'Not Applied',
      searchedAt: now,
      sourceRef: data.sourceRef ?? null,
      salaryMin: data.salaryMin ?? null,
      salaryMax: data.salaryMax ?? null,
      salaryCurrency: data.salaryCurrency ?? null,
      employmentType: data.employmentType ?? null,
      fixedTermMonths: data.fixedTermMonths ?? null,
      homeOffice: data.homeOffice ?? null,
      adLanguage: data.adLanguage ?? null,
    }).returning()

    await db.insert(schema.jobEvents).values({
      jobId: inserted!.id,
      type: 'saved',
      at: now,
      notes: `Saved from ${data.site}`,
      source: 'system',
    })

    if (data.description?.trim()) {
      const parsed = parseJobDescription(data.description)
      await db
        .insert(schema.jobDescriptions)
        .values({
          jobUrl,
          raw: data.description,
          skills: parsed.skills,
          companyInfo: parsed.companyInfo,
          pay: parsed.pay,
          other: parsed.other,
          language: parsed.language,
          scrapedAt: now,
        })
        .onConflictDoNothing()
    }

    // Write to Google Sheet
    try {
      await ensureJobSearchTab()
      await appendToJobSearchTab([{
        company,
        role: data.title,
        platform: data.site,
        jobUrl,
        sourceUrl,
        country: loc.country,
        state: loc.state,
        city: loc.city,
        workType: '',
        sponsorship: '',
        recruiterEmail: '',
        recruiterPhone: '',
        status: 'new',
        searchedAt: now,
        date: today,
      }])
    } catch (err) {
      console.error('Failed to write to Google Sheet (job was still saved locally):', err)
    }

    return inserted
  })
