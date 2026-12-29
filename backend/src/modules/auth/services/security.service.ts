// Changing the password and seeing where the account is signed in.
import { and, desc, eq, gt, isNull, ne } from 'drizzle-orm'
import { db } from '../../../config/database.js'
import { authAccounts, sessions } from '../../../db/schema.js'
import { hashPassword, verifyPassword } from '../../../shared/security/password.js'
import { hashSessionToken } from './session.service.js'

/** Returns a message when it cannot be done. Every other device is signed out. */
export async function changePassword(userId: string, token: string, current: unknown, next: unknown): Promise<string | undefined> {
  if (typeof current !== 'string' || typeof next !== 'string') return 'Write both passwords.'
  if (next.length < 8) return 'Password must be at least 8 characters'
  if (Buffer.byteLength(next, 'utf8') > 72) return 'Password cannot exceed 72 bytes'
  const [account] = await db.select().from(authAccounts).where(and(eq(authAccounts.userId, userId), eq(authAccounts.provider, 'password'))).limit(1)
  if (!account?.passwordHash) return 'This account signs in with Google and has no password.'
  if (!(await verifyPassword(current, account.passwordHash))) return 'The current password is not right.'
  const passwordHash = await hashPassword(next)
  await db.batch([
    db.update(authAccounts).set({ passwordHash }).where(and(eq(authAccounts.userId, userId), eq(authAccounts.provider, 'password'))),
    db.delete(sessions).where(and(eq(sessions.userId, userId), ne(sessions.tokenHash, hashSessionToken(token)))),
  ])
}

// "Chrome on Android": enough to tell devices apart, nothing more is kept.
export function deviceName(agent: string | undefined): string {
  const find = (list: [RegExp, string][]) => list.find(([pattern]) => pattern.test(agent ?? ''))?.[1]
  const browser = find([[/Edg\//, 'Edge'], [/OPR\//, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']])
  const system = find([[/iPhone|iPad/, 'iPhone or iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Mac OS/, 'Mac'], [/Linux/, 'Linux']])
  return [browser ?? 'A browser', system].filter(Boolean).join(' on ')
}

export async function labelSession(token: string, agent: string | undefined) {
  await db.update(sessions).set({ device: deviceName(agent) }).where(and(eq(sessions.tokenHash, hashSessionToken(token)), isNull(sessions.device)))
}

export async function listDevices(userId: string, token: string, agent: string | undefined) {
  await labelSession(token, agent)
  const mine = hashSessionToken(token)
  const rows = await db.select().from(sessions).where(and(eq(sessions.userId, userId), gt(sessions.expiresAt, new Date()))).orderBy(desc(sessions.createdAt)).limit(50)
  return rows.map((s) => ({ id: s.id, device: s.device ?? 'Unknown device', signedInAt: s.createdAt.getTime(), current: s.tokenHash === mine }))
}

export async function signOutDevice(userId: string, token: string, sessionId: string): Promise<boolean> {
  const result = await db.delete(sessions).where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId), ne(sessions.tokenHash, hashSessionToken(token))))
  return result.rowsAffected > 0
}
