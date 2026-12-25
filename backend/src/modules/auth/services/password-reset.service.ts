import { randomUUID } from 'node:crypto'
import { and, desc, eq, gt, isNull, lt, sql } from 'drizzle-orm'

import { db } from '../../../config/database.js'
import { authAccounts, sessions, users, verificationCodes } from '../../../db/schema.js'
import { generateOtp, hashOtp, verifyOtp } from '../../../shared/security/otp.js'
import { hashPassword } from '../../../shared/security/password.js'
import { isEmailConfigured, sendOtpEmail } from './email.service.js'

const PURPOSE = 'password_reset'
const EXPIRY_MS = 5 * 60 * 1000
const COOLDOWN_MS = 60 * 1000
const MAX_ATTEMPTS = 5
const INVALID = 'Code is invalid or expired'

// Only accounts that already sign in with a password can reset it.
async function findAccount(email: string) {
  const [row] = await db
    .select({ userId: users.id, accountId: authAccounts.id })
    .from(users)
    .innerJoin(authAccounts, and(eq(authAccounts.userId, users.id), eq(authAccounts.provider, 'password')))
    .where(eq(users.email, email))
    .limit(1)
  return row
}

// The caller always answers the same way, so nobody can learn which emails have accounts.
export async function requestPasswordReset(emailInput: string): Promise<void> {
  const email = emailInput.trim().toLowerCase()
  const account = await findAccount(email)
  if (!account) {
    console.log('Password reset: no password account for that email, nothing sent')
    return
  }

  const now = Date.now()
  const [latest] = await db
    .select({ createdAt: verificationCodes.createdAt })
    .from(verificationCodes)
    .where(and(eq(verificationCodes.userId, account.userId), eq(verificationCodes.purpose, PURPOSE)))
    .orderBy(desc(verificationCodes.createdAt))
    .limit(1)
  if (latest && now - latest.createdAt.getTime() < COOLDOWN_MS) {
    console.log('Password reset: a code was sent under a minute ago, nothing sent')
    return
  }

  const code = generateOtp()
  await db.transaction(async (tx) => {
    await tx
      .update(verificationCodes)
      .set({ usedAt: new Date(now) })
      .where(and(eq(verificationCodes.userId, account.userId), eq(verificationCodes.purpose, PURPOSE), isNull(verificationCodes.usedAt)))
    await tx.insert(verificationCodes).values({
      id: randomUUID(),
      userId: account.userId,
      purpose: PURPOSE,
      codeHash: hashOtp(code, PURPOSE, account.userId, email),
      expiresAt: new Date(now + EXPIRY_MS),
      attempts: 0,
      createdAt: new Date(now),
    })
  })

  const delivery = await sendOtpEmail({ to: email, code, subject: 'Reset your Hopomo password' })
  if (!delivery.success) console.error('Password reset: email failed:', delivery.error)
  else console.log(isEmailConfigured() ? 'Password reset: code emailed' : 'Password reset: email is not set up in .env')
}

export async function resetPassword(
  emailInput: string,
  code: string,
  password: string,
): Promise<{ success: boolean; message: string }> {
  const email = emailInput.trim().toLowerCase()
  if (password.length < 8) return { success: false, message: 'Password must be at least 8 characters' }
  if (Buffer.byteLength(password, 'utf8') > 72) return { success: false, message: 'Password cannot exceed 72 bytes' }

  const account = await findAccount(email)
  if (!account) return { success: false, message: INVALID }

  const [record] = await db
    .select()
    .from(verificationCodes)
    .where(and(
      eq(verificationCodes.userId, account.userId),
      eq(verificationCodes.purpose, PURPOSE),
      isNull(verificationCodes.usedAt),
      gt(verificationCodes.expiresAt, new Date()),
      lt(verificationCodes.attempts, MAX_ATTEMPTS),
    ))
    .orderBy(desc(verificationCodes.createdAt))
    .limit(1)
  if (!record) return { success: false, message: INVALID }

  // Count the try before checking it, so guesses cannot run in parallel past the limit.
  const counted = await db
    .update(verificationCodes)
    .set({ attempts: sql`${verificationCodes.attempts} + 1` })
    .where(and(eq(verificationCodes.id, record.id), lt(verificationCodes.attempts, MAX_ATTEMPTS)))
    .returning({ id: verificationCodes.id })
  if (!counted.length || !verifyOtp(code, PURPOSE, account.userId, email, record.codeHash)) {
    return { success: false, message: INVALID }
  }

  const passwordHash = await hashPassword(password)
  return db.transaction(async (tx) => {
    const claimed = await tx
      .update(verificationCodes)
      .set({ usedAt: new Date() })
      .where(and(eq(verificationCodes.id, record.id), isNull(verificationCodes.usedAt)))
      .returning({ id: verificationCodes.id })
    if (!claimed.length) return { success: false, message: INVALID }

    await tx.update(authAccounts).set({ passwordHash }).where(eq(authAccounts.id, account.accountId))
    // The code proved the email is theirs. Sign out everywhere, in case someone else had the old password.
    await tx.update(users).set({ emailVerifiedAt: new Date() }).where(and(eq(users.id, account.userId), isNull(users.emailVerifiedAt)))
    await tx.delete(sessions).where(eq(sessions.userId, account.userId))
    return { success: true, message: 'Password changed' }
  })
}
