import { getRequestSession } from './auth.server.ts'
import { getSignedInDevices } from './devices.api.ts'
import { getJobs } from './jobs.api.ts'
import { getSheetsStatus, importFromSheet, removeSheetsUrl, setSheetsUrl } from './sheets.api.ts'
import { disconnectGmailAccount, getGmailStatus, getSavedEmails, scanOneCompany } from './gmail.api.ts'
import { deleteLlmModel, getLlmModels, getLlmStatus, switchLlmModel } from './llm.api.ts'
import { addJobBoardResultToTracker, listJobSources, searchMultiBoard } from './jobspy.api.ts'
import { getApplicationQueue, markReviewed, queueDryRun, submitApproved } from './queue.api.ts'
import { dismissError, getApplyErrors } from './error-log.api.ts'
import { getJobPreferences } from './preferences.api.ts'
import {
  addCompany,
  addFeedItemToTracker,
  checkCompanyNow,
  getCompany,
  getWatchKeywords,
  getWatchNews,
  listCompanies,
  markFeedSeen,
  mergeCompanies,
  setCompanyWatched,
  setWatchKeywords,
  updateCompany,
} from './companies.api.ts'
import {
  addJobNote,
  getContact,
  getFollowUps,
  getJobDetail,
  listContacts,
  logOutreach,
  mergeJobs,
  revealClient,
  saveContact,
  setFollowUp,
  setJobStatus,
} from './contacts.api.ts'
import { addInterview, getInterviewCalendar, getUpcomingInterviews, setInterviewOutcome, updateInterview } from './interviews.api.ts'
import { createTask, getTask } from './mobile-tasks.server.ts'

/**
 * Server functions the phone app may call through POST /api/mobile/fn/<name>.
 *
 * The app reuses the web app's own server code instead of a second API. Only functions listed
 * here are reachable, each with JSON in and JSON out.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyServerFn = (options?: any) => Promise<unknown>

export const MOBILE_FUNCTIONS: Record<string, AnyServerFn> = {
  getJobs,
  getSheetsStatus,
  setSheetsUrl,
  removeSheetsUrl,
  importFromSheet,
  getGmailStatus,
  getSavedEmails,
  scanOneCompany,
  disconnectGmailAccount,
  getLlmStatus,
  getLlmModels,
  switchLlmModel,
  deleteLlmModel,
  getSignedInDevices,
  getJobPreferences,
  addJobBoardResultToTracker,
  listJobSources,
  listCompanies,
  getCompany,
  addCompany,
  updateCompany,
  mergeCompanies,
  getWatchNews,
  markFeedSeen,
  addFeedItemToTracker,
  getWatchKeywords,
  setWatchKeywords,
  listContacts,
  getContact,
  saveContact,
  setFollowUp,
  getFollowUps,
  logOutreach,
  revealClient,
  mergeJobs,
  setJobStatus,
  addJobNote,
  getJobDetail,
  addInterview,
  updateInterview,
  setInterviewOutcome,
  getUpcomingInterviews,
  getInterviewCalendar,
  markReviewed,
  dismissError,
  // Screenshots are large base64 images; the phone gets the list without them.
  getApplicationQueue: async () =>
    (await getApplicationQueue()).map(({ screenshotImage: _image, ...item }) => item),
  getApplyErrors: async (options?: { data: { dismissed?: boolean } }) =>
    (await getApplyErrors({ data: options?.data ?? {} })).map(({ screenshotImage: _image, ...item }) => item),
}

/**
 * Slow work (searches, Playwright dry runs and submits) runs as a background task. The phone
 * starts it with POST /api/mobile/task/<name> and polls GET /api/mobile/task/<id>.
 */
export const MOBILE_TASKS: Record<string, AnyServerFn> = {
  searchMultiBoard,
  setCompanyWatched,
  checkCompanyNow,
  queueDryRun,
  submitApproved,
  importFromSheet,
  switchLlmModel,
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body ?? null), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}

/** 401 unless the request carries a valid session (device token or browser cookie). */
export async function requireMobileSession(): Promise<Response | null> {
  const session = await getRequestSession()
  return session ? null : json({ error: 'Not signed in' }, 401)
}

export async function callMobileFunction(name: string, request: Request): Promise<Response> {
  const denied = await requireMobileSession()
  if (denied) return denied
  const fn = Object.prototype.hasOwnProperty.call(MOBILE_FUNCTIONS, name) ? MOBILE_FUNCTIONS[name] : undefined
  if (!fn) return json({ error: `Unknown function: ${name}` }, 404)
  let body: { data?: unknown } = {}
  const text = await request.text()
  if (text) {
    try {
      body = JSON.parse(text)
    } catch {
      return json({ error: 'Body must be JSON' }, 400)
    }
  }
  try {
    const result = body.data === undefined ? await fn() : await fn({ data: body.data })
    return json({ result })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return json({ error: message }, 500)
  }
}

async function readData(request: Request): Promise<{ data?: unknown } | Response> {
  const text = await request.text()
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    return json({ error: 'Body must be JSON' }, 400)
  }
}

export async function startMobileTask(name: string, request: Request): Promise<Response> {
  const denied = await requireMobileSession()
  if (denied) return denied
  const fn = Object.prototype.hasOwnProperty.call(MOBILE_TASKS, name) ? MOBILE_TASKS[name] : undefined
  if (!fn) return json({ error: `Unknown task: ${name}` }, 404)
  const body = await readData(request)
  if (body instanceof Response) return body
  const task = createTask(name, () => (body.data === undefined ? fn() : fn({ data: body.data })))
  return json(task, 202)
}

export async function getMobileTask(id: string): Promise<Response> {
  const denied = await requireMobileSession()
  if (denied) return denied
  const task = getTask(id)
  return task ? json(task) : json({ error: 'Task not found (it may have expired)' }, 404)
}
