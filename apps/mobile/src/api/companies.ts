import { call, runTask } from './rpc'

export type CompanyKind = 'employer' | 'agency'

export interface CompanySummary {
  id: number
  name: string
  kind: CompanyKind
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

export interface FeedItem {
  id: number
  companyId: number | null
  title: string
  company: string | null
  location: string | null
  remote: boolean | null
  url: string | null
  applyUrl: string | null
  postedAt: string | null
  firstSeenAt: string
  seenByUser: boolean
  matches?: boolean
}

export interface Contact {
  id: number
  name: string
  companyId: number | null
  role: string | null
  email: string | null
  phone: string | null
  linkedinUrl: string | null
  xingUrl: string | null
  notes: string | null
  lastContactAt: string | null
  followUpAt: string | null
}

export interface CompanyDetail {
  company: {
    id: number
    name: string
    kind: CompanyKind
    watched: boolean
    careersUrl: string | null
    website: string | null
    atsPlatform: string | null
    notes: string | null
    city: string | null
    lastCheckedAt: string | null
    lastCheckError: string | null
  }
  board: { platform: string; slug: string } | null
  roles: (FeedItem & { matches: boolean })[]
  jobs: { id: number; role: string | null; company: string; applicationStatus: string | null; companyId: number | null; viaCompanyId: number | null; clientHint: string | null }[]
  contacts: Contact[]
}

export const listCompanies = (filter: 'watching' | 'agencies' | 'all') => call<CompanySummary[]>('listCompanies', { filter })
export const getCompany = (id: number) => call<CompanyDetail>('getCompany', { id })
export const addCompany = (input: string, opts: { watch?: boolean; kind?: CompanyKind } = {}) =>
  call<{ id: number; board: { platform: string; slug: string } | null }>('addCompany', { input, ...opts })
export const updateCompany = (id: number, patch: { name?: string; kind?: CompanyKind; careersUrl?: string | null; notes?: string | null }) =>
  call<{ success: boolean }>('updateCompany', { id, ...patch })
export const setCompanyWatched = (id: number, watched: boolean) =>
  runTask<{ open: number; added: number; error?: string }>('setCompanyWatched', { id, watched })
export const checkCompanyNow = (id: number) => runTask<{ open: number; added: number; error?: string }>('checkCompanyNow', { id })
export const getWatchNews = () => call<{ count: number; items: FeedItem[]; keywords: string[] }>('getWatchNews')
export const markFeedSeen = (ids: number[] | 'all') => call<{ success: boolean }>('markFeedSeen', ids === 'all' ? { all: true } : { ids })
export const addFeedItemToTracker = (id: number) => call<{ id: number; duplicate?: boolean }>('addFeedItemToTracker', { id })
export const getWatchKeywords = () => call<string[]>('getWatchKeywords')
export const setWatchKeywords = (keywords: string[]) => call<string[]>('setWatchKeywords', { keywords })
