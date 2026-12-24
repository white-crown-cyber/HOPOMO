
import { randomUUID } from 'node:crypto'
import { and, eq, or } from 'drizzle-orm'

import { db } from '../../../config/database.js'
import { users, authAccounts } from '../../../db/schema.js'
import { hashPassword } from '../../../shared/security/password.js'
import { createEmailVerification } from './email-verification.service.js'
import { isEmailConfigured } from './email.service.js'

type RegisterInput = {
  username: string
  displayName: string
  email: string
  password: string
}

type RegistrationResult = {
  success: boolean
  message: string
  userId?: string
}

export async function registerUser(
  input: RegisterInput,
): Promise<RegistrationResult> {
  const username = input.username.trim().toLowerCase()
  const displayName = input.displayName.trim()
  const email = input.email.trim().toLowerCase()
  const password = input.password

  if (!/^[a-z0-9_]{3,24}$/.test(username)) {
    return {
      success: false,
      message: 'Username must be 3-24 characters and contain only letters, numbers or underscores',
    }
  }

  if (displayName.length < 2 || displayName.length > 50) {
    return {
      success: false,
      message: 'Display name must be 2-50 characters',
    }
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      success: false,
      message: 'Invalid email address',
    }
  }

  if (password.length < 8) {
    return {
      success: false,
      message: 'Password must be at least 8 characters',
    }
  }

  if (Buffer.byteLength(password, 'utf8') > 72) {
    return {
      success: false,
      message: 'Password cannot exceed 72 bytes',
    }
  }

  const existingUser = await db
    .select({
      id: users.id,
    })
    .from(users)
    .where(
      or(
        eq(users.username, username),
        eq(users.email, email),
      ),
    )
    .limit(1)

  if (existingUser.length > 0) {
    return {
      success: false,
      message: 'Username or email already exists',
    }
  }

  const passwordHash = await hashPassword(password)
  const userId = randomUUID()
  const accountId = randomUUID()
  const now = new Date()

  await db.transaction(async (tx) => {
    await tx.insert(users).values({
      id: userId,
      username,
      displayName,
      email,
      createdAt: now,
      updatedAt: now,
    })

    await tx.insert(authAccounts).values({
      id: accountId,
      userId,
      provider: 'password',
      providerAccountId: email,
      passwordHash,
      createdAt: now,
    })
  })

  // Trigger email verification after the account is created. Email delivery
  // is gated on configuration, so a missing email setup never blocks
  // registration — the user can request a code again via resend-verification.
  // The verification result is acknowledged but never blocks registration.
  let verification: { success: boolean; message: string; emailSent?: boolean }
  try {
    verification = await createEmailVerification(userId)
  } catch {
    console.error(`Registration ${userId}: email verification failed`)
    verification = { success: false, message: 'Email verification creation failed' }
  }

  if (!verification.success && isEmailConfigured()) {
    console.error(`Registration ${userId}: email verification delivery failed`)
  }

  return {
    success: true,
    message: 'Account created successfully',
    userId,
  }
}
