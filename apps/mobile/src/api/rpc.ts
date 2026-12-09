import { PinnedFetch } from 'app-pinnedfetch'
import { clearToken, saveSession, type PairingLink, type Session } from '../lib/session'
import { errorMessage } from '../ui/alert'

/**
 * Talks to the web app's mobile API:
 * - POST /api/mobile/session         sign in with the app password, get a device token
 * - POST /api/mobile/pair            trade a one-time pairing code for a device token
 * - POST /api/mobile/fn/<name>       call an allowlisted server function
 * - POST /api/mobile/task/<name>     start slow work; GET /api/mobile/task/<id> to poll it
 */

let session: Session | null = null
const signedOutListeners = new Set<() => void>()

export class NotSignedInError extends Error {
  constructor() {
    super('Signed out. Please sign in again.')
  }
}

export function setSession(next: Session | null) {
  session = next
}

export function getSession(): Session | null {
  return session
}

export function onSignedOut(listener: () => void): () => void {
  signedOutListeners.add(listener)
  return () => {
    signedOutListeners.delete(listener)
  }
}

function signedOut() {
  clearToken()
  session = null
  for (const listener of signedOutListeners) listener()
}

const pinned = new PinnedFetch()

interface RawResponse {
  status: number
  ok: boolean
  text: string
}

/**
 * One HTTP request. Paired servers (with a pin) go through PinnedFetch, which only talks to the
 * server whose certificate matches; others use the system's normal HTTPS checks.
 */
async function send(
  target: { serverUrl: string; pin?: string },
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  body?: unknown,
  token?: string,
): Promise<RawResponse> {
  const url = `${target.serverUrl}${path}`
  const json = body === undefined ? '' : JSON.stringify(body)
  if (target.pin) {
    const res = await pinned.request({ url, method, body: json, token: token ?? '', pin: target.pin, timeoutSeconds: 30 })
    return { status: res.status, ok: res.status >= 200 && res.status < 300, text: res.body }
  }
  const res = await fetch(url, {
    method,
    headers: token
      ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
      : { 'Content-Type': 'application/json' },
    body: json || undefined,
  })
  return { status: res.status, ok: res.ok, text: await res.text() }
}

function readJson(text: string): unknown {
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    throw new Error('The server did not answer with JSON. Check the server address.')
  }
}

async function request<T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<T> {
  if (!session) throw new NotSignedInError()
  const res = await send(session, method, path, body, session.token)
  if (res.status === 401) {
    signedOut()
    throw new NotSignedInError()
  }
  const json = readJson(res.text) as { error?: string } | null
  if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`)
  return json as T
}

export async function signIn(serverUrl: string, password: string, deviceName: string): Promise<Session> {
  const token = await getToken({ serverUrl }, '/api/mobile/session', { password, deviceName })
  return start({ serverUrl, token })
}

/** Pairs with a server from a pairing link: pinned HTTPS, no password needed. */
export async function pair(link: PairingLink, deviceName: string): Promise<Session> {
  const target = { serverUrl: link.serverUrl, pin: link.pin }
  const token = await getToken(target, '/api/mobile/pair', { code: link.code, deviceName })
  return start({ ...target, token })
}

async function getToken(target: { serverUrl: string; pin?: string }, path: string, body: unknown): Promise<string> {
  let res
  try {
    res = await send(target, 'POST', path, body)
  } catch (error) {
    const reason = errorMessage(error)
    // A server with only an IP address has a self-signed certificate, which normal sign-in rejects.
    const hint = !target.pin && /certificate|secure connection|TLS|SSL/i.test(reason)
      ? ' This server needs a pairing link instead of a password.'
      : ''
    throw new Error(`Could not reach ${target.serverUrl}. ${reason}${hint}`.trim())
  }
  const json = readJson(res.text) as { token?: string; error?: string } | null
  if (!res.ok || !json?.token) throw new Error(json?.error || `HTTP ${res.status}`)
  return json.token
}

function start(next: Session): Session {
  saveSession(next)
  session = next
  return next
}

export async function signOut(): Promise<void> {
  try {
    await request('DELETE', '/api/mobile/session')
  } catch {
    // Sign out locally even if the server can't be reached.
  }
  signedOut()
}

/** Calls a server function and returns its result. */
export async function call<T>(name: string, data?: unknown): Promise<T> {
  const body = await request<{ result: T }>('POST', `/api/mobile/fn/${name}`, data === undefined ? {} : { data })
  return body.result
}

interface TaskState<T> {
  id: string
  status: 'running' | 'done' | 'failed'
  result: T | null
  error: string | null
}

const sleep = (ms: number) => new Promise<void>(done => setTimeout(done, ms))

/**
 * Runs slow server work (search, dry run, submit) as a background task and waits for it,
 * checking every couple of seconds. The phone can lock meanwhile; the server keeps going.
 */
export async function runTask<T>(name: string, data?: unknown, pollMs = 2000): Promise<T> {
  let task = await request<TaskState<T>>('POST', `/api/mobile/task/${name}`, data === undefined ? {} : { data })
  while (task.status === 'running') {
    await sleep(pollMs)
    task = await request<TaskState<T>>('GET', `/api/mobile/task/${task.id}`)
  }
  if (task.status === 'failed') throw new Error(task.error || 'The task failed')
  return task.result as T
}
