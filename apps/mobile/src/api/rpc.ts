import { clearToken, saveSession, type Session } from '../lib/session'

/**
 * Talks to the web app's mobile API:
 * - POST /api/mobile/session         sign in with the app password, get a device token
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

async function readJson(res: { json: () => Promise<unknown>; text: () => Promise<string> }): Promise<unknown> {
  const text = await res.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    throw new Error('The server did not answer with JSON. Check the server address.')
  }
}

async function request<T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<T> {
  if (!session) throw new NotSignedInError()
  const res = await fetch(`${session.serverUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (res.status === 401) {
    signedOut()
    throw new NotSignedInError()
  }
  const json = (await readJson(res)) as { error?: string } | null
  if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`)
  return json as T
}

export async function signIn(serverUrl: string, password: string, deviceName: string): Promise<Session> {
  let res
  try {
    res = await fetch(`${serverUrl}/api/mobile/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password, deviceName }),
    })
  } catch (error) {
    throw new Error(`Could not reach ${serverUrl}. ${error instanceof Error ? error.message : ''}`.trim())
  }
  const json = (await readJson(res)) as { token?: string; error?: string } | null
  if (!res.ok || !json?.token) throw new Error(json?.error || `HTTP ${res.status}`)
  const next = { serverUrl, token: json.token }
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
