import { cleanJobTitle, isKnownAgency } from '@job-app-bot/shared/companies'
import type { JobSpyResult } from '#/lib/types.ts'
import type { JobSource, SourceQuery } from './types.ts'
import { detectAdLanguage, termVariants } from './util.ts'

// Bundesagentur für Arbeit job search. No official API licence: the endpoint and its public key are
// documented by the community (https://jobsuche.api.bund.dev). Personal use, low volume, cached.
const BASE = process.env.ARBEITSAGENTUR_URL || 'https://rest.arbeitsagentur.de/jobboerse/jobsuche-service'
const HEADERS = { 'X-API-Key': 'jobboerse-jobsuche', Accept: 'application/json' }
const CACHE_MS = 60 * 60 * 1000

interface BaAddress { ort?: string; plz?: string; region?: string; land?: string }
export interface BaJob {
  referenznummer: string
  stellenangebotsTitel?: string
  titel?: string
  firma?: string
  externeURL?: string
  stellenlokationen?: { adresse?: BaAddress }[]
  arbeitsort?: BaAddress
  gehaltsspanneVon?: number
  gehaltsspanneBis?: number
  verguetungsangabe?: string
  vertragsdauer?: string
  befristungInMonaten?: number
  homeofficemoeglich?: boolean
  homeofficetyp?: string
  datumErsteVeroeffentlichung?: string
  veroeffentlichungszeitraum?: { von?: string }
  stellenangebotsBeschreibung?: string
}

const cache = new Map<string, { at: number; value: unknown }>()

async function getJson<T>(url: string): Promise<T> {
  const hit = cache.get(url)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as T
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(20_000) })
  if (!res.ok) throw new Error(`Arbeitsagentur: ${res.status} ${res.statusText}`)
  const value = (await res.json()) as T
  cache.set(url, { at: Date.now(), value })
  if (cache.size > 300) cache.delete(cache.keys().next().value as string)
  return value
}

export function baDetailPage(refnr: string): string {
  return `https://www.arbeitsagentur.de/jobsuche/jobdetail/${encodeURIComponent(refnr)}`
}

function locationOf(job: BaJob): string {
  const places = (job.stellenlokationen ?? []).map((l) => l.adresse).filter(Boolean) as BaAddress[]
  if (job.arbeitsort) places.unshift(job.arbeitsort)
  const first = places[0]
  if (!first) return 'Germany'
  const country = first.land && first.land !== 'DEUTSCHLAND' ? `, ${first.land.charAt(0)}${first.land.slice(1).toLowerCase()}` : ', Germany'
  const more = places.length > 1 ? ` (+${places.length - 1} more)` : ''
  return `${first.ort ?? first.region ?? ''}${country}${more}`
}

/** One BA ad as a search result. */
export function mapBaJob(job: BaJob, agency: boolean): JobSpyResult {
  const title = job.stellenangebotsTitel ?? job.titel ?? 'Untitled'
  const page = baDetailPage(job.referenznummer)
  const yearly = job.verguetungsangabe === 'JAHRESGEHALT'
  const fixedTerm = job.vertragsdauer === 'BEFRISTET'
  return {
    title: cleanJobTitle(title),
    company: job.firma ?? 'Unknown',
    location: locationOf(job),
    jobUrl: job.externeURL || page,
    applyUrl: job.externeURL || null,
    sourceUrl: page,
    site: 'arbeitsagentur',
    source: 'arbeitsagentur',
    sourceRef: job.referenznummer,
    datePosted: job.veroeffentlichungszeitraum?.von ?? job.datumErsteVeroeffentlichung ?? null,
    description: job.stellenangebotsBeschreibung ?? null,
    salaryMin: job.gehaltsspanneVon ?? null,
    salaryMax: job.gehaltsspanneBis ?? null,
    salaryCurrency: job.gehaltsspanneVon != null ? 'EUR' : null,
    salaryInterval: job.gehaltsspanneVon != null ? (yearly ? 'yearly' : 'monthly') : null,
    jobType: null,
    isRemote: null,
    agency: agency || isKnownAgency(job.firma ?? ''),
    employmentType: job.vertragsdauer === 'UNBEFRISTET' ? 'permanent' : fixedTerm ? 'fixed_term' : null,
    fixedTermMonths: fixedTerm ? (job.befristungInMonaten ?? null) : null,
    homeOffice: job.homeofficemoeglich === true ? 'hybrid' : job.homeofficemoeglich === false ? 'no' : null,
    adLanguage: detectAdLanguage(title, job.stellenangebotsBeschreibung),
  }
}

function searchUrl(q: SourceQuery, term: string, extra: Record<string, string> = {}): string {
  const p = new URLSearchParams({ angebotsart: '1', page: '1', size: String(Math.min(Math.max(q.limit, 10), 100)), was: term, ...extra })
  if (q.location) p.set('wo', q.location)
  if (q.location && q.distanceKm) p.set('umkreis', String(q.distanceKm))
  if (q.hoursOld) p.set('veroeffentlichtseit', String(Math.min(100, Math.ceil(q.hoursOld / 24))))
  return `${BASE}/pc/v6/jobs?${p}`
}

type BaList = { ergebnisliste?: BaJob[]; stellenangebote?: BaJob[]; maxErgebnisse?: number }
const list = (r: BaList) => r.ergebnisliste ?? r.stellenangebote ?? []

export const arbeitsagentur: JobSource = {
  id: 'arbeitsagentur',
  label: 'Arbeitsagentur',
  group: 'germany',
  kind: 'query',
  defaultOn: true,
  async search(q) {
    const hideAgencies = q.hideAgencies === true
    const seen = new Map<string, JobSpyResult>()
    // Sequential on purpose: a few requests per search, no bursts.
    for (const term of termVariants(q.term)) {
      const extra: Record<string, string> = hideAgencies ? { pav: 'false', zeitarbeit: 'false' } : {}
      const main = list(await getJson<BaList>(searchUrl(q, term, extra)))
      // The list doesn't say which ads are from agencies; these two filtered searches do.
      const agencyRefs = new Set<string>()
      if (!hideAgencies && main.length) {
        for (const flag of ['pav', 'zeitarbeit']) {
          for (const j of list(await getJson<BaList>(searchUrl(q, term, { [flag]: 'true' })))) agencyRefs.add(j.referenznummer)
        }
      }
      for (const job of main) {
        if (!seen.has(job.referenznummer)) seen.set(job.referenznummer, mapBaJob(job, agencyRefs.has(job.referenznummer)))
      }
    }
    return [...seen.values()].slice(0, q.limit)
  },
}

/** Full ad text for one BA ad (the search list has none). */
export async function fetchBaDescription(refnr: string): Promise<string | null> {
  const id = Buffer.from(refnr).toString('base64')
  try {
    const job = await getJson<BaJob>(`${BASE}/pc/v4/jobdetails/${id}`)
    return job.stellenangebotsBeschreibung ?? null
  } catch {
    return null
  }
}
