import { pictureUrl } from '../../../shared/pictures.js'
import {
  createHash,
  randomBytes,
  randomUUID,
} from 'node:crypto'
import { and, eq, gt, isNull } from 'drizzle-orm'

import { db } from '../../../config/database.js'
import { sessions, users } from '../../../db/schema.js'
import { isVerifiedAccount } from '../../../shared/security/verified.js'

export const SESSION_DURATION_MS =
  7 * 24 * 60 * 60 * 1000

export const SESSION_COOKIE_NAME = 'hopomo_session'

export function hashSessionToken(token: string): string {
  return createHash('sha256')
    .update(token)
    .digest('hex')
}

export async function createSession(userId: string): Promise<string> {
  const sessionToken = randomBytes(32).toString('hex')
  const now = new Date()

  await db.insert(sessions).values({
    id: randomUUID(),
    userId,
    tokenHash: hashSessionToken(sessionToken),
    expiresAt: new Date(now.getTime() + SESSION_DURATION_MS),
    createdAt: now,
  })

  return sessionToken
}

export async function getSessionUser(token: string) {
  if (!token) return null

  const tokenHash = hashSessionToken(token)

  const [result] = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      email: users.email,
      avatarUrl: users.avatarUrl,
      bio: users.bio,
      emailVerifiedAt: users.emailVerifiedAt,
      role: users.role,
      updatedAt: users.updatedAt,
      sessionId: sessions.id,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(
      and(
        eq(sessions.tokenHash, tokenHash),
        gt(sessions.expiresAt, new Date()),
        isNull(users.suspendedAt),
      ),
    )
    .limit(1)

  if (!result) return null

  const { sessionId, updatedAt, ...user } = result

  return { ...user, avatarUrl: pictureUrl(user.id, user.avatarUrl, updatedAt, 'avatar'), verified: isVerifiedAccount(user.email, user.emailVerifiedAt) }
}

export async function revokeSession(token: string): Promise<void> {
  if (!token) return

  await db
    .delete(sessions)
    .where(
      eq(sessions.tokenHash, hashSessionToken(token)),
    )
}
