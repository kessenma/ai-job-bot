import { SecureStore } from 'app-securestore'

/** Where the server is and the device token it gave this phone. Both live in the Keychain. */
export interface Session {
  serverUrl: string
  token: string
}

const store = new SecureStore()
const URL_KEY = 'serverUrl'
const TOKEN_KEY = 'deviceToken'

export function loadSession(): Session | null {
  try {
    const serverUrl = store.getItem(URL_KEY)
    const token = store.getItem(TOKEN_KEY)
    return serverUrl && token ? { serverUrl, token } : null
  } catch {
    return null
  }
}

export function saveSession(session: Session) {
  store.setItem(URL_KEY, session.serverUrl)
  store.setItem(TOKEN_KEY, session.token)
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
