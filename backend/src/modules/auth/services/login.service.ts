import { and, eq, or } from 'drizzle-orm'

import { db } from '../../../config/database.js'
import { users, authAccounts } from '../../../db/schema.js'
import { verifyPassword } from '../../../shared/security/password.js'
import { createSession } from './session.service.js'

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
      suspendedAt: users.suspendedAt,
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
    // The app shows one message for all cases; the reason stays in the server terminal.
    console.log('Login refused: no account with that email or username')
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
    console.log('Login refused: this account has no password (made with Google)')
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
    console.log('Login refused: the password does not match')
    return {
      success: false,
      message: 'Invalid email/username or password',
    }
  }

  // Said only after the password was right, so it tells a stranger nothing.
  if (user.suspendedAt) {
    return {
      success: false,
      message: 'This account is suspended. Write to hopomo.official@gmail.com if you think this is a mistake.',
    }
  }

  const sessionToken = await createSession(user.id)

  return {
    success: true,
    message: 'Login successful',
    userId: user.id,
    sessionToken,
  }
}
