import { afterAll, describe, expect, it } from 'nitro-ui-harness'
import { SecureStore } from 'app-securestore'
import { call, getSession, runTask, setSession, signIn, signOut } from '../api/rpc'
import { loadSession } from '../lib/session'

// Runs inside the app on a simulator against a local web dev server:
//   APP_PASSWORD=test-pass-123 DATA_DIR=<scratch> bun --bun vite dev --port 3010 --host 127.0.0.1
// plus the fake JobSpy/Playwright services. See docs/mobile-app-testing.md.
const SERVER = 'http://127.0.0.1:3010'
const PASSWORD = 'test-pass-123'

describe('SecureStore', () => {
  it('round-trips a value', () => {
    const store = new SecureStore()
    store.setItem('harness-probe', 'hello')
    expect(store.getItem('harness-probe')).toBe('hello')
    store.removeItem('harness-probe')
    expect(store.getItem('harness-probe')).toBeUndefined()
  })
})

describe('mobile API', () => {
  afterAll(async () => {
    if (getSession()) await signOut()
  })

  it('rejects a wrong password', async () => {
    await expect(signIn(SERVER, 'wrong', 'harness')).rejects.toThrow('Wrong password')
  })

  it('signs in and stores the session', async () => {
    const session = await signIn(SERVER, PASSWORD, 'harness')
    expect(session.token.length).toBeGreaterThan(20)
    expect(loadSession()).toEqual(session)
  })

  it('calls a server function', async () => {
    const jobs = await call<unknown[]>('getJobs')
    expect(Array.isArray(jobs)).toBe(true)
  })

  it('runs a search as a background task', async () => {
    const found = await runTask<{ total: number; results: { jobUrl: string }[] }>(
      'searchMultiBoard',
      { sites: ['indeed'], searchTerm: 'harness' },
      500,
    )
    expect(found.total).toBeGreaterThan(0)
  }, 30000)

  it('treats a revoked token as signed out', async () => {
    const session = getSession()!
    setSession({ ...session, token: 'revoked' })
    await expect(call('getJobs')).rejects.toThrow('Signed out')
    expect(getSession()).toBeNull()
    setSession(session)
  })
})
