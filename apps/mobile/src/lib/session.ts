import { SecureStore } from 'app-securestore'

/** Where the server is and the device token it gave this phone. All of it lives in the Keychain. */
export interface Session {
  serverUrl: string
  token: string
  /**
   * Set for servers paired with a link: the SHA-256 of their self-signed certificate. Requests then
   * go through PinnedFetch and only reach a server with exactly that certificate.
   */
  pin?: string
}

const store = new SecureStore()
const URL_KEY = 'serverUrl'
const TOKEN_KEY = 'deviceToken'
const PIN_KEY = 'certificatePin'

export function loadSession(): Session | null {
  try {
    const serverUrl = store.getItem(URL_KEY)
    const token = store.getItem(TOKEN_KEY)
    const pin = store.getItem(PIN_KEY)
    if (!serverUrl || !token) return null
    return pin ? { serverUrl, token, pin } : { serverUrl, token }
  } catch {
    return null
  }
}

export function saveSession(session: Session) {
  store.setItem(URL_KEY, session.serverUrl)
  store.setItem(TOKEN_KEY, session.token)
  if (session.pin) store.setItem(PIN_KEY, session.pin)
  else store.removeItem(PIN_KEY)
}

export function clearToken() {
  store.removeItem(TOKEN_KEY)
}

export function lastServerUrl(): string | null {
  try {
    return store.getItem(URL_KEY) ?? null
  } catch {
    return null
  }
}

/** "jobs.example.com" -> "https://jobs.example.com". Plain http is only allowed for this Mac. */
export function normalizeServerUrl(input: string): string {
  let url = input.trim().replace(/\/+$/, '')
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`
  return url
}

export function isInsecureRemote(url: string): boolean {
  if (!/^http:\/\//i.test(url)) return false
  const host = url.replace(/^http:\/\//i, '').split(/[/:]/)[0]
  return !(host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local'))
}

export interface PairingLink {
  serverUrl: string
  code: string
  pin: string
}

function decode(value: string): string {
  return decodeURIComponent(value.replace(/\+/g, ' '))
}

/** Reads `jobbot://pair?server=…&code=…&pin=…`. Returns null for anything else. */
export function parsePairingLink(input: string): PairingLink | null {
  const text = input.trim()
  const match = /^jobbot:\/\/pair\?(.+)$/i.exec(text)
  if (!match) return null
  const params: Record<string, string> = {}
  for (const part of match[1].split('&')) {
    const [key, value = ''] = part.split('=')
    if (key) params[decode(key)] = decode(value)
  }
  const { server, code, pin } = params
  if (!server || !code || !pin || !/^https:\/\//i.test(server)) return null
  return { serverUrl: server.replace(/\/+$/, ''), code, pin }
}
