import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { getCookie, getRequestHeader, getRequestUrl, setCookie, deleteCookie } from '@tanstack/react-start/server'
import { and, eq, lt, isNotNull } from 'drizzle-orm'
import { db, schema } from '@job-app-bot/db'

/**
 * App sign-in.
 *
 * Browsers get a random session token in an HttpOnly cookie. Phones get a device token they send
 * as `Authorization: Bearer <token>`. Both are stored as SHA-256 hashes in `auth_sessions`, so
 * every request is checked against its own token.
 */

export const SESSION_COOKIE = 'jab_session'
const WEB_SESSION_DAYS = 30

export type SessionKind = 'web' | 'device'
/** Stored in the same table: a one-time code from a pairing link, traded for a device token. */
type RowKind = SessionKind | 'pairing'
const PAIRING_MINUTES = 15

export interface SessionInfo {
  id: number
  kind: SessionKind
  name: string | null
  createdAt: string
  lastUsedAt: string | null
}

function getAppPassword(): string {
  const pw = process.env.APP_PASSWORD
  if (!pw) throw new Error('APP_PASSWORD env var is not set')
  return pw
}

export function verifyPassword(password: string): boolean {
  const expected = createHash('sha256').update(getAppPassword()).digest()
  const given = createHash('sha256').update(String(password ?? '')).digest()
  return timingSafeEqual(expected, given)
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** Creates a session and returns its raw token. Only the hash is stored. */
export async function createSessionToken(kind: RowKind, name: string | null, now = new Date()): Promise<string> {
  const token = randomBytes(32).toString('base64url')
  const lifetimeMs =
    kind === 'web' ? WEB_SESSION_DAYS * 24 * 60 * 60 * 1000 : kind === 'pairing' ? PAIRING_MINUTES * 60 * 1000 : null
  const expiresAt = lifetimeMs === null ? null : new Date(now.getTime() + lifetimeMs).toISOString()
  await db.insert(schema.authSessions).values({
    tokenHash: hashToken(token),
    kind,
    name,
    createdAt: now.toISOString(),
    lastUsedAt: now.toISOString(),
    expiresAt,
  })
  return token
}

/** Returns the session for a raw token, or null when it is unknown, revoked or expired. */
export async function findSession(token: string | undefined | null, now = new Date()): Promise<SessionInfo | null> {
  if (!token) return null
  const rows = await db
    .select()
    .from(schema.authSessions)
    .where(eq(schema.authSessions.tokenHash, hashToken(token)))
    .limit(1)
  const row = rows[0]
  // Pairing codes are only good for /api/mobile/pair, never as a session.
  if (!row || row.kind === 'pairing') return null
  if (row.expiresAt && new Date(row.expiresAt).getTime() <= now.getTime()) {
    await db.delete(schema.authSessions).where(eq(schema.authSessions.id, row.id))
    return null
  }
  // Record use at most once a minute to keep writes down.
  const last = row.lastUsedAt ? new Date(row.lastUsedAt).getTime() : 0
  if (now.getTime() - last > 60_000) {
    await db
      .update(schema.authSessions)
      .set({ lastUsedAt: now.toISOString() })
      .where(eq(schema.authSessions.id, row.id))
  }
  return {
    id: row.id,
    kind: row.kind as SessionKind,
    name: row.name,
    createdAt: row.createdAt,
    lastUsedAt: row.lastUsedAt,
  }
}

/** A one-time pairing code, valid for 15 minutes. Its link goes to the phone; only the hash is kept. */
export async function createPairingCode(now = new Date()): Promise<string> {
  return createSessionToken('pairing', null, now)
}

/**
 * Trades a pairing code for a device token. The code is deleted on first use, right or wrong
 * device name, so a link works once.
 */
export async function redeemPairingCode(code: string, deviceName: string, now = new Date()): Promise<string | null> {
  const rows = await db
    .select()
    .from(schema.authSessions)
    .where(and(eq(schema.authSessions.tokenHash, hashToken(code)), eq(schema.authSessions.kind, 'pairing')))
    .limit(1)
  const row = rows[0]
  if (!row) return null
  await db.delete(schema.authSessions).where(eq(schema.authSessions.id, row.id))
  if (row.expiresAt && new Date(row.expiresAt).getTime() <= now.getTime()) return null
  return createSessionToken('device', deviceName, now)
}

export async function deleteSessionToken(token: string | undefined | null): Promise<void> {
  if (!token) return
  await db.delete(schema.authSessions).where(eq(schema.authSessions.tokenHash, hashToken(token)))
}

export async function deleteExpiredSessions(now = new Date()): Promise<void> {
  await db
    .delete(schema.authSessions)
    .where(and(isNotNull(schema.authSessions.expiresAt), lt(schema.authSessions.expiresAt, now.toISOString())))
}

export async function listDeviceSessions(): Promise<SessionInfo[]> {
  const rows = await db.select().from(schema.authSessions).where(eq(schema.authSessions.kind, 'device'))
  return rows.map((row) => ({
    id: row.id,
    kind: 'device' as const,
    name: row.name,
    createdAt: row.createdAt,
    lastUsedAt: row.lastUsedAt,
  }))
}

export async function revokeDeviceSession(id: number): Promise<void> {
  await db
    .delete(schema.authSessions)
    .where(and(eq(schema.authSessions.id, id), eq(schema.authSessions.kind, 'device')))
}

// ---- Request helpers (only valid inside a request) ----

export function bearerToken(header: string | undefined | null): string | null {
  if (!header) return null
  const match = /^Bearer\s+(.+)$/i.exec(header.trim())
  return match ? match[1].trim() : null
}

/** The token on the current request: the session cookie, or a bearer token from the app. */
export function getRequestToken(): string | null {
  return getCookie(SESSION_COOKIE) ?? bearerToken(getRequestHeader('authorization')) ?? null
}

export async function getRequestSession(): Promise<SessionInfo | null> {
  return findSession(getRequestToken())
}

export async function startWebSession(): Promise<void> {
  const token = await createSessionToken('web', null)
  const forwardedProto = getRequestHeader('x-forwarded-proto') ?? ''
  const secure = forwardedProto.includes('https') || getRequestUrl().protocol === 'https:'
  setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: WEB_SESSION_DAYS * 24 * 60 * 60,
  })
}

export async function endWebSession(): Promise<void> {
  await deleteSessionToken(getCookie(SESSION_COOKIE))
  deleteCookie(SESSION_COOKIE, { path: '/' })
}
