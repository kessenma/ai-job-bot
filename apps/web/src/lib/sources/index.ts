import type { JobSpyResult } from '#/lib/types.ts'
import type { JobSource, JobSourceInfo, SourceQuery } from './types.ts'
import { jobspy } from './jobspy.ts'

export type { JobSource, JobSourceInfo, SourceQuery } from './types.ts'

/** Every job source the server knows. Order = order of chips in the app. */
const SOURCES: JobSource[] = [jobspy]

function available(source: JobSource): boolean {
  return !source.needsKey || !!process.env[source.needsKey]
}

export function getSource(id: string): JobSource | undefined {
  return SOURCES.find((s) => s.id === id && available(s))
}

/** Sources the app can offer, without their sub-sites. */
export function listSources(): JobSourceInfo[] {
  return SOURCES.filter(available).map((s) => ({
    id: s.id,
    label: s.label,
    group: s.group,
    scraped: !!s.scraped,
    defaultOn: !!s.defaultOn,
  }))
}

/**
 * Splits the requested ids into sources. A JobSpy site id ('indeed') selects JobSpy with that site;
 * a registry id ('arbeitsagentur') selects that source. Unknown ids are reported, not thrown.
 */
export function resolveSources(ids: string[]): { plan: { source: JobSource; sites?: string[] }[]; unknown: string[] } {
  const plan: { source: JobSource; sites?: string[] }[] = []
  const unknown: string[] = []
  const multi = new Map<JobSource, string[]>()
  for (const id of ids) {
    const direct = getSource(id)
    if (direct && !direct.sites) {
      if (!plan.some((p) => p.source === direct)) plan.push({ source: direct })
      continue
    }
    const parent = SOURCES.find((s) => available(s) && s.sites?.includes(id))
    if (parent) {
      multi.set(parent, [...(multi.get(parent) ?? []), id])
      continue
    }
    unknown.push(id)
  }
  for (const [source, sites] of multi) plan.push({ source, sites })
  return { plan, unknown }
}

export interface MultiSearchResult {
  status: 'success'
  results: JobSpyResult[]
  total: number
  /** Per-source failures; the search still returns what the others found. */
  errors: Record<string, string>
}

/** Runs the chosen sources in parallel. Throws only when every source failed. */
export async function searchSources(ids: string[], query: SourceQuery): Promise<MultiSearchResult> {
  const { plan, unknown } = resolveSources(ids)
  const errors: Record<string, string> = {}
  for (const id of unknown) errors[id] = 'Unknown source'
  if (plan.length === 0) throw new Error(unknown.length ? `Unknown source: ${unknown.join(', ')}` : 'No sources selected')

  const settled = await Promise.allSettled(plan.map((p) => p.source.search({ ...query, sites: p.sites })))
  const results: JobSpyResult[] = []
  settled.forEach((s, i) => {
    const id = plan[i]!.source.id
    if (s.status === 'fulfilled') results.push(...s.value)
    else errors[id] = s.reason instanceof Error ? s.reason.message : String(s.reason)
  })
  if (results.length === 0 && settled.every((s) => s.status === 'rejected')) {
    // Keep the old single-source behaviour: one failing source fails the search with its message.
    const first = settled[0] as PromiseRejectedResult
    throw first.reason instanceof Error ? first.reason : new Error(String(first.reason))
  }
  return { status: 'success', results, total: results.length, errors }
}
