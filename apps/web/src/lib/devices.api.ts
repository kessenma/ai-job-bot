import { createServerFn } from '@tanstack/react-start'
import path from 'node:path'
import { getRequestUrl } from '@tanstack/react-start/server'
import { pairingLink, readPin } from '../../tls.ts'
import { createPairingCode, listDeviceSessions, revokeDeviceSession } from './auth.server.ts'

/** Phones signed in with the app password. Shown in Settings so a lost phone can be cut off. */
export const getSignedInDevices = createServerFn({ method: 'GET' }).handler(async () => {
  return listDeviceSessions()
})

export const revokeSignedInDevice = createServerFn({ method: 'POST' })
  .inputValidator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    await revokeDeviceSession(data.id)
    return { success: true }
  })

/**
 * A one-time link that pairs a phone over HTTPS with this server's self-signed certificate.
 * Only works when the server runs with HTTPS_PORT (see apps/web/tls.ts).
 */
export const createPairingLink = createServerFn({ method: 'POST' }).handler(async () => {
  const httpsPort = process.env.HTTPS_PORT
  const pin = readPin(process.env.DATA_DIR || path.resolve(process.cwd(), 'data'))
  if (!httpsPort || !pin) {
    throw new Error('Pairing links need HTTPS_PORT set on the server. Phones can sign in with the password instead.')
  }
  const host = (process.env.PUBLIC_HOST ?? '').split(',')[0]?.trim() || getRequestUrl().hostname
  const code = await createPairingCode()
  return { link: pairingLink(`https://${host}:${httpsPort}`, code, pin), expiresInMinutes: 15 }
})
