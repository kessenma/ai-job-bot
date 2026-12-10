import type { JobSpyResult } from '#/lib/types.ts'

/** What the user asked for, in source-neutral terms. */
export interface SourceQuery {
  term: string
  location?: string
  /** Radius around location, in km. */
  distanceKm?: number
  remote?: boolean
  /** JobSpy-style country name, e.g. 'germany'. */
  country?: string
  jobType?: string
  hoursOld?: number
  limit: number
  /** Only for multi-site sources (JobSpy): which of its sites to use. */
  sites?: string[]
  /** Leave out ads from recruiting and staffing agencies. */
  hideAgencies?: boolean
  /** Only ads written in English. */
  englishOnly?: boolean
}

export type SourceGroup = 'germany' | 'remote' | 'companies' | 'scraped' | 'paid'

export interface JobSource {
  id: string
  label: string
  group: SourceGroup
  /** 'query' calls an API live; 'feed' searches items polled into job_feed_items. */
  kind: 'query' | 'feed'
  /** Data collected by scraping other sites (shown with a small tag in the app). */
  scraped?: boolean
  /** Env var that must be set for this source to be offered. */
  needsKey?: string
  /** Sub-sites for multi-site sources (JobSpy: indeed, linkedin, …). */
  sites?: string[]
  /** Offered and checked by default in the phone's Find tab. */
  defaultOn?: boolean
  search(query: SourceQuery): Promise<JobSpyResult[]>
}

/** Public description of a source, for the app's chips. */
export interface JobSourceInfo {
  id: string
  label: string
  group: SourceGroup
  scraped: boolean
  defaultOn: boolean
  /** Sub-sites the app can pick (JobSpy only). */
  sites?: string[]
}
