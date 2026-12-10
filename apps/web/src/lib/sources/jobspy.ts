import type { JobSpyResult } from '#/lib/types.ts'
import type { JobSource } from './types.ts'

const JOBSPY_URL = process.env.JOBSPY_SERVICE_URL || 'http://localhost:8085'

/** Sites the JobSpy service scrapes. The phone and web app send these ids as "sites". */
export const JOBSPY_SITES = ['indeed', 'linkedin', 'glassdoor', 'google', 'zip_recruiter', 'bayt', 'naukri']

export const jobspy: JobSource = {
  id: 'jobspy',
  label: 'JobSpy',
  group: 'scraped',
  kind: 'query',
  scraped: true,
  sites: JOBSPY_SITES,
  async search(q) {
    const res = await fetch(`${JOBSPY_URL}/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sites: q.sites,
        search_term: q.term,
        location: q.location || undefined,
        distance: q.distanceKm ?? 50,
        is_remote: q.remote ?? false,
        job_type: q.jobType || undefined,
        results_wanted: q.limit,
        hours_old: q.hoursOld || undefined,
        country: q.country || 'usa',
      }),
      signal: AbortSignal.timeout(120_000),
    })
    if (!res.ok) throw new Error(`JobSpy service error: ${res.status} ${res.statusText}`)
    const body = (await res.json()) as { status: string; results: JobSpyResult[]; total: number; message?: string }
    if (body.status === 'error') throw new Error(body.message || 'Search failed')
    return body.results.map((r) => ({ ...r, source: 'jobspy' }))
  },
}
