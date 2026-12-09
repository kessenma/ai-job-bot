import { createServerFn } from '@tanstack/react-start'
import { listDeviceSessions, revokeDeviceSession } from './auth.server.ts'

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
