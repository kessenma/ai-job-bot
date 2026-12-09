import { createFileRoute } from '@tanstack/react-router'
import { redeemPairingCode } from '#/lib/auth.server.ts'
import { json } from '#/lib/mobile-api.server.ts'

/**
 * Pairing with a link instead of the password. POST { code, deviceName } returns { token } for
 * `Authorization: Bearer`. The code comes from Settings → Signed-in phones or `bun apps/web/pair.ts`
 * and works once.
 */
export const Route = createFileRoute('/api/mobile/pair')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: { code?: unknown; deviceName?: unknown }
        try {
          body = await request.json()
        } catch {
          return json({ error: 'Body must be JSON' }, 400)
        }
        const name =
          typeof body.deviceName === 'string' && body.deviceName.trim() ? body.deviceName.trim().slice(0, 80) : 'Phone'
        const token = typeof body.code === 'string' && body.code ? await redeemPairingCode(body.code, name) : null
        if (!token) {
          await new Promise((done) => setTimeout(done, 500))
          return json({ error: 'This pairing link is used or expired. Make a new one.' }, 401)
        }
        return json({ token })
      },
    },
  },
})
