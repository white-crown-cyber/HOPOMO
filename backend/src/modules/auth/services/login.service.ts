import { randomBytes, randomUUID } from 'node:crypto'
import { and, eq, or } from 'drizzle-orm'

import { db } from '../../../config/database.js'
import { users, authAccounts, sessions } from '../../../db/schema.js'
import { verifyPassword } from '../../../shared/security/password.js'
import {
  SESSION_DURATION_MS,
  hashSessionToken,
} from './session.service.js'

type LoginInput = {
  identifier: string
  password: string
}

type LoginResult = {
  success: boolean
  message: string
  userId?: string
  sessionToken?: string
}

export async function loginUser(
  input: LoginInput,
): Promise<LoginResult> {
  const identifier = input.identifier.trim().toLowerCase()
  const password = input.password

  if (!identifier || !password) {
    return {
      success: false,
      message: 'Invalid email/username or password',
    }
  }

  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
    })
    .from(users)
    .where(
      or(
        eq(users.email, identifier),
        eq(users.username, identifier),
      ),
    )
    .limit(1)

  if (!user?.email) {
    return {
      success: false,
      message: 'Invalid email/username or password',
    }
  }

  const [account] = await db
    .select({
      passwordHash: authAccounts.passwordHash,
    })
    .from(authAccounts)
    .where(
      and(
        eq(authAccounts.userId, user.id),
        eq(authAccounts.provider, 'password'),
        eq(authAccounts.providerAccountId, user.email),
      ),
    )
    .limit(1)

  if (!account?.passwordHash) {
    return {
      success: false,
      message: 'Invalid email/username or password',
    }
  }

  const passwordValid = await verifyPassword(
    password,
    account.passwordHash,
  )

  if (!passwordValid) {
    return {
      success: false,
      message: 'Invalid email/username or password',
    }
  }

  const sessionToken = randomBytes(32).toString('hex')
  const now = new Date()

  await db.insert(sessions).values({
    id: randomUUID(),
    userId: user.id,
    tokenHash: hashSessionToken(sessionToken),
    expiresAt: new Date(now.getTime() + SESSION_DURATION_MS),
    createdAt: now,
  })

  return {
    success: true,
    message: 'Login successful',
    userId: user.id,
    sessionToken,
  }
}
