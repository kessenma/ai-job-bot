import type { JobSpyResult } from '../lib/shared'
import { call, runTask } from './rpc'

export type QueueStatus = 'pending' | 'approved' | 'rejected' | 'submitted' | 'failed' | 'expired'

export interface QueueItem {
  id: number
  jobId: number | null
  jobUrl: string
  company: string
  role: string | null
  handler: string
  atsPlatform: string | null
  /** JSON: { label, value, type }[] */
  filledFields: string
  /** JSON: { label, type, required }[] */
  skippedFields: string | null
  /** JSON: { label, type, options?, required }[] */
  unansweredQuestions: string | null
  suitabilityScore: number | null
  status: QueueStatus
  failureReason: string | null
  createdAt: string
  submittedAt: string | null
}

export interface ApplyError {
  id: number
  jobUrl: string | null
  handler: string
  errorType: string
  errorMessage: string | null
  createdAt: string
}

export interface SearchOptions {
  sites: string[]
  searchTerm: string
  location?: string
  isRemote?: boolean
  resultsWanted?: number
  hoursOld?: number
  country?: string
}

export function searchJobBoards(options: SearchOptions) {
  return runTask<{ results: JobSpyResult[]; total: number }>('searchMultiBoard', options)
}

export function addToTracker(result: JobSpyResult) {
  return call<{ id: number; duplicate?: boolean }>('addJobBoardResultToTracker', {
    title: result.title,
    company: result.company,
    jobUrl: result.jobUrl,
    location: result.location,
    site: result.site,
    description: result.description ?? null,
  })
}

/** Fills the application form without submitting, and puts it in the queue for review. */
export function dryRun(job: { jobUrl: string; company: string; role?: string; jobId?: number }) {
  return runTask<QueueItem>('queueDryRun', job)
}

export function getQueue() {
  return call<QueueItem[]>('getApplicationQueue')
}

export function review(id: number, action: 'approved' | 'rejected') {
  return call<{ success: boolean }>('markReviewed', { id, action })
}

export function submitApproved(ids: number[]) {
  return runTask<{ submitted: number; failed: number; expired: number; errors: string[] }>('submitApproved', { ids })
}

export function getApplyErrors() {
  return call<ApplyError[]>('getApplyErrors', { dismissed: false })
}

export function dismissError(id: number) {
  return call<{ success: boolean }>('dismissError', { id })
}

export function parseList<T>(json: string | null): T[] {
  if (!json) return []
  try {
    const value = JSON.parse(json)
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}
