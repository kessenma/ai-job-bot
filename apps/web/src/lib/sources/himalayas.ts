import { cleanJobTitle, isKnownAgency } from '@job-app-bot/shared/companies'
import type { JobSpyResult } from '#/lib/types.ts'
import type { JobSource } from './types.ts'
import { detectAdLanguage, htmlToText } from './util.ts'

// Remote jobs open to people in Germany. Terms (https://himalayas.app/api): keep applicationLink as is,
// credit Himalayas, don't pass jobs on to other boards, drop expired ones.
const SEARCH = process.env.HIMALAYAS_URL || 'https://himalayas.app/jobs/api/search'

interface HimalayasJob {
  title: string
  companyName: string
  employmentType?: string
  minSalary?: number | null
  maxSalary?: number | null
  salaryPeriod?: string
  currency?: string
  locationRestrictions?: string[]
  description?: string
  pubDate?: number
  expiryDate?: number
  applicationLink: string
  guid: string
}

export function mapHimalayasJob(j: HimalayasJob): JobSpyResult {
  const description = htmlToText(j.description)
  const where = j.locationRestrictions?.length && j.locationRestrictions.length <= 3 ? j.locationRestrictions.join(', ') : 'Europe'
  return {
    title: cleanJobTitle(j.title),
    company: j.companyName,
    location: `Remote (${where})`,
    jobUrl: j.applicationLink,
    applyUrl: j.applicationLink,
    sourceUrl: j.guid,
    site: 'himalayas',
    source: 'himalayas',
    sourceRef: j.guid,
    datePosted: j.pubDate ? new Date(j.pubDate * 1000).toISOString().slice(0, 10) : null,
    description,
    salaryMin: j.minSalary ?? null,
    salaryMax: j.maxSalary ?? null,
    salaryCurrency: j.minSalary != null ? (j.currency ?? null) : null,
    salaryInterval: j.minSalary != null ? (j.salaryPeriod === 'annual' ? 'yearly' : (j.salaryPeriod ?? null)) : null,
    jobType: j.employmentType ?? null,
    isRemote: true,
    agency: isKnownAgency(j.companyName),
    employmentType: /contract|temporary/i.test(j.employmentType ?? '') ? 'fixed_term' : /full|part/i.test(j.employmentType ?? '') ? 'permanent' : null,
    fixedTermMonths: null,
    homeOffice: 'yes',
    adLanguage: detectAdLanguage(j.title, description),
  }
}

export const himalayas: JobSource = {
  id: 'himalayas',
  label: 'Remote (Himalayas)',
  group: 'remote',
  kind: 'query',
  defaultOn: true,
  async search(q) {
    const out: JobSpyResult[] = []
    const now = Date.now() / 1000
    for (let page = 1; page <= 3 && out.length < q.limit; page++) {
      const p = new URLSearchParams({ q: q.term, country: 'DE', page: String(page) })
      const res = await fetch(`${SEARCH}?${p}`, { signal: AbortSignal.timeout(20_000), headers: { Accept: 'application/json' } })
      if (!res.ok) throw new Error(`Himalayas: ${res.status} ${res.statusText}`)
      const body = (await res.json()) as { jobs?: HimalayasJob[]; totalCount?: number }
      const jobs = body.jobs ?? []
      for (const j of jobs) if (!j.expiryDate || j.expiryDate > now) out.push(mapHimalayasJob(j))
      if (jobs.length < 20) break
    }
    return out.slice(0, q.limit)
  },
}
