/**
 * Prints a one-time link that pairs the phone app with this server.
 *
 *   docker exec <web container> bun apps/web/pair.ts [public host]
 *
 * The host defaults to PUBLIC_HOST. Needs HTTPS_PORT (the app only pairs over pinned HTTPS).
 * The link works once, for 15 minutes.
 */
import path from 'node:path'
import { createHash, randomBytes } from 'node:crypto'
import { db, schema } from '@job-app-bot/db'
import { runMigrations } from '@job-app-bot/db/migrate'
import { ensureCertificate, pairingLink } from './tls.ts'

const host = process.argv[2] || (process.env.PUBLIC_HOST ?? '').split(',')[0]?.trim()
const httpsPort = process.env.HTTPS_PORT
const dataDir = process.env.DATA_DIR || path.resolve(process.cwd(), 'data')
if (!host || !httpsPort) {
  console.error('Usage: bun apps/web/pair.ts <public host or IP>   (HTTPS_PORT must be set)')
  process.exit(1)
}

runMigrations()
const { pin } = ensureCertificate(dataDir, [host])
const code = randomBytes(32).toString('base64url')
const now = new Date()
await db.insert(schema.authSessions).values({
  tokenHash: createHash('sha256').update(code).digest('hex'),
  kind: 'pairing',
  name: null,
  createdAt: now.toISOString(),
  lastUsedAt: null,
  expiresAt: new Date(now.getTime() + 15 * 60 * 1000).toISOString(),
})
console.log(pairingLink(`https://${host}:${httpsPort}`, code, pin))
