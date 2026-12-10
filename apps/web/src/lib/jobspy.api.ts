import { createServerFn } from '@tanstack/react-start'
import type { JobResultInput } from './jobs-add.server.ts'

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
  .inputValidator((data: JobResultInput) => data)
  .handler(async ({ data }) => {
    const { saveJobResult } = await import('./jobs-add.server.ts')
    return saveJobResult(data)
  })
