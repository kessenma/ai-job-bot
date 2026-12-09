import { createMiddleware } from '@tanstack/react-start'
import { getRequestSession } from './auth.server.ts'

/** Server functions anyone can call: they are how a visitor signs in. */
const PUBLIC_SERVER_FNS = new Set(['getAuthState', 'loginWithPassword', 'logoutSession'])

/**
 * Runs before every server function (registered in src/start.ts). The route guards in the pages
 * only control what the browser shows; this check protects the data itself.
 */
export const requireSession = createMiddleware({ type: 'function' }).server(async ({ next, serverFnMeta }) => {
  if (!PUBLIC_SERVER_FNS.has(serverFnMeta.name)) {
    const session = await getRequestSession()
    if (!session) {
      throw new Error('Not signed in')
    }
  }
  return next()
})
