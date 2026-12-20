import { createHash } from 'node:crypto'
import { and, eq, gt } from 'drizzle-orm'

import { db } from '../../../config/database.js'
import { sessions, users } from '../../../db/schema.js'

export const SESSION_DURATION_MS =
  7 * 24 * 60 * 60 * 1000

export const SESSION_COOKIE_NAME = 'hopomo_session'

export function hashSessionToken(token: string): string {
  return createHash('sha256')
    .update(token)
    .digest('hex')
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
      sessionId: sessions.id,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(
      and(
        eq(sessions.tokenHash, tokenHash),
        gt(sessions.expiresAt, new Date()),
      ),
    )
    .limit(1)

  if (!result) return null

  const { sessionId, ...user } = result

  return user
}

export async function revokeSession(token: string): Promise<void> {
  if (!token) return

  await db
    .delete(sessions)
    .where(
      eq(sessions.tokenHash, hashSessionToken(token)),
    )
}
