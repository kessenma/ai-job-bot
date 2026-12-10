import { createServerFn } from '@tanstack/react-start'
import type { CompanyKind } from './companies.server.ts'

// Companies, agencies and the careers-page watchlist (docs/job-hunt-plan.md, phase 2).

export const listCompanies = createServerFn({ method: 'POST' })
  .inputValidator((data: { filter?: 'watching' | 'agencies' | 'all' } | undefined) => data ?? {})
  .handler(async ({ data }) => {
    const { listCompanies, refreshWatchedInBackground } = await import('./companies.server.ts')
    refreshWatchedInBackground()
    return listCompanies(data.filter ?? 'all')
  })

export const getCompany = createServerFn({ method: 'POST' })
  .inputValidator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    const { getCompany } = await import('./companies.server.ts')
    return getCompany(data.id)
  })

export const addCompany = createServerFn({ method: 'POST' })
  .inputValidator((data: { input: string; watch?: boolean; kind?: CompanyKind }) => data)
  .handler(async ({ data }) => {
    const { addCompany } = await import('./companies.server.ts')
    return addCompany(data.input, { watch: data.watch, kind: data.kind })
  })

export const updateCompany = createServerFn({ method: 'POST' })
  .inputValidator((data: { id: number; name?: string; kind?: CompanyKind; careersUrl?: string | null; website?: string | null; notes?: string | null; city?: string | null }) => data)
  .handler(async ({ data }) => {
    const { updateCompany } = await import('./companies.server.ts')
    const { id, ...patch } = data
    await updateCompany(id, patch)
    return { success: true }
  })

export const setCompanyWatched = createServerFn({ method: 'POST' })
  .inputValidator((data: { id: number; watched: boolean }) => data)
  .handler(async ({ data }) => {
    const { setWatched } = await import('./companies.server.ts')
    return setWatched(data.id, data.watched)
  })

export const checkCompanyNow = createServerFn({ method: 'POST' })
  .inputValidator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    const { checkCompany } = await import('./companies.server.ts')
    return checkCompany(data.id)
  })

export const mergeCompanies = createServerFn({ method: 'POST' })
  .inputValidator((data: { fromId: number; intoId: number }) => data)
  .handler(async ({ data }) => {
    const { mergeCompanies } = await import('./companies.server.ts')
    await mergeCompanies(data.fromId, data.intoId)
    return { success: true }
  })

export const getWatchNews = createServerFn({ method: 'GET' }).handler(async () => {
  const { getWatchNews } = await import('./companies.server.ts')
  return getWatchNews()
})

export const markFeedSeen = createServerFn({ method: 'POST' })
  .inputValidator((data: { ids?: number[]; all?: boolean }) => data)
  .handler(async ({ data }) => {
    const { markFeedSeen } = await import('./companies.server.ts')
    await markFeedSeen(data.all ? 'all' : (data.ids ?? []))
    return { success: true }
  })

export const addFeedItemToTracker = createServerFn({ method: 'POST' })
  .inputValidator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    const { addFeedItemToTracker } = await import('./companies.server.ts')
    return addFeedItemToTracker(data.id)
  })

export const getWatchKeywords = createServerFn({ method: 'GET' }).handler(async () => {
  const { getWatchKeywords } = await import('./companies.server.ts')
  return getWatchKeywords()
})

export const setWatchKeywords = createServerFn({ method: 'POST' })
  .inputValidator((data: { keywords: string[] }) => data)
  .handler(async ({ data }) => {
    const { setWatchKeywords } = await import('./companies.server.ts')
    return setWatchKeywords(data.keywords)
  })
