import { createFileRoute } from '@tanstack/react-router'
import {
  bearerToken,
  createSessionToken,
  deleteSessionToken,
  getRequestSession,
  verifyPassword,
} from '#/lib/auth.server.ts'
import { json } from '#/lib/mobile-api.server.ts'

/**
 * Phone sign-in. POST { password, deviceName } returns { token } for `Authorization: Bearer`.
 * GET checks the token. DELETE signs this phone out.
 */
export const Route = createFileRoute('/api/mobile/session')({
  server: {
    handlers: {
      GET: async () => {
        const session = await getRequestSession()
        if (!session) return json({ error: 'Not signed in' }, 401)
        return json({ signedIn: true, name: session.name })
      },
      POST: async ({ request }) => {
        let body: { password?: unknown; deviceName?: unknown }
        try {
          body = await request.json()
        } catch {
          return json({ error: 'Body must be JSON' }, 400)
        }
        if (typeof body.password !== 'string' || !verifyPassword(body.password)) {
          // Slow down guessing a little.
          await new Promise((done) => setTimeout(done, 500))
          return json({ error: 'Wrong password' }, 401)
        }
        const name = typeof body.deviceName === 'string' && body.deviceName.trim() ? body.deviceName.trim().slice(0, 80) : 'Phone'
        const token = await createSessionToken('device', name)
        return json({ token })
      },
      DELETE: async ({ request }) => {
        await deleteSessionToken(bearerToken(request.headers.get('authorization')))
        return json({ signedOut: true })
      },
    },
  },
})
