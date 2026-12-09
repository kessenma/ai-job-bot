import { getRequestSession } from './auth.server.ts'
import { getSignedInDevices } from './devices.api.ts'
import { getJobs } from './jobs.api.ts'
import { getSheetsStatus, importFromSheet, removeSheetsUrl, setSheetsUrl } from './sheets.api.ts'
import { disconnectGmailAccount, getGmailStatus, getSavedEmails, scanOneCompany } from './gmail.api.ts'
import { deleteLlmModel, getLlmModels, getLlmStatus, switchLlmModel } from './llm.api.ts'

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
