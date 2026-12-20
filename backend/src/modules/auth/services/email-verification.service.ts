import { randomUUID } from 'node:crypto'
import {
  eq,
  and,
  gt,
  lt,
  isNull,
  desc,
  sql,
} from 'drizzle-orm'

import { db } from '../../../config/database.js'
import {
  users,
  verificationCodes,
} from '../../../db/schema.js'

import {
  generateOtp,
  hashOtp,
  verifyOtp,
} from '../../../shared/security/otp.js'

const OTP_EXPIRY_MS = 5 * 60 * 1000
const RESEND_COOLDOWN_MS = 60 * 1000
const MAX_ATTEMPTS = 5

const PURPOSE = 'email_verification'

type ServiceResult = {
  success: boolean
  message: string
}

export async function createEmailVerification(
  userId: string,
): Promise<ServiceResult> {
  const now = Date.now()

  return db.transaction(async (tx) => {
    const [user] = await tx
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)

    if (!user || !user.email) {
      return {
        success: false,
        message: 'User or email address not found',
      }
    }

    if (user.emailVerifiedAt) {
      return {
        success: false,
        message: 'Email is already verified',
      }
    }

    const [latestCode] = await tx
      .select()
      .from(verificationCodes)
      .where(
        and(
          eq(verificationCodes.userId, userId),
          eq(verificationCodes.purpose, PURPOSE),
        ),
      )
      .orderBy(desc(verificationCodes.createdAt))
      .limit(1)

    if (
      latestCode &&
      now - latestCode.createdAt.getTime() <
        RESEND_COOLDOWN_MS
    ) {
      return {
        success: false,
        message:
          'Please wait before requesting another code',
      }
    }

    const otp = generateOtp()

    // Bind OTP to purpose, user and current email.
    const codeHash = hashOtp(
      otp,
      PURPOSE,
      userId,
      user.email,
    )

    // Invalidate previous unused OTP codes.
    await tx
      .update(verificationCodes)
      .set({
        usedAt: new Date(now),
      })
      .where(
        and(
          eq(verificationCodes.userId, userId),
          eq(verificationCodes.purpose, PURPOSE),
          isNull(verificationCodes.usedAt),
        ),
      )

    // Create a new OTP record.
    await tx.insert(verificationCodes).values({
      id: randomUUID(),
      userId,
      purpose: PURPOSE,
      codeHash,
      expiresAt: new Date(now + OTP_EXPIRY_MS),
      attempts: 0,
      createdAt: new Date(now),
    })

    // TODO: Integrate secure email delivery.
    // OTP must be sent to user.email.
    // Never expose OTP in an API response.
    // Handle delivery failures before production use.

    return {
      success: true,
      message: 'Verification code created',
    }
  })
}

export async function verifyEmailCode(
  userId: string,
  code: string,
): Promise<ServiceResult> {
  const now = Date.now()

  return db.transaction(async (tx) => {
    const [user] = await tx
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)

    if (!user || !user.email) {
      return {
        success: false,
        message: 'User or email address not found',
      }
    }

    if (user.emailVerifiedAt) {
      return {
        success: false,
        message: 'Email is already verified',
      }
    }

    // Find latest available verification code.
    const [record] = await tx
      .select()
      .from(verificationCodes)
      .where(
        and(
          eq(verificationCodes.userId, userId),
          eq(verificationCodes.purpose, PURPOSE),
          isNull(verificationCodes.usedAt),
          gt(
            verificationCodes.expiresAt,
            new Date(now),
          ),
        ),
      )
      .orderBy(desc(verificationCodes.createdAt))
      .limit(1)

    if (!record) {
      return {
        success: false,
        message:
          'Verification code is invalid or expired',
      }
    }

    if (record.attempts >= MAX_ATTEMPTS) {
      return {
        success: false,
        message:
          'Maximum verification attempts reached',
      }
    }

    // Verify OTP against user and current email.
    const valid = verifyOtp(
      code,
      PURPOSE,
      userId,
      user.email,
      record.codeHash,
    )

    if (!valid) {
      const updated = await tx
        .update(verificationCodes)
        .set({
          attempts: sql`${verificationCodes.attempts} + 1`,
        })
        .where(
          and(
            eq(verificationCodes.id, record.id),
            eq(
              verificationCodes.attempts,
              record.attempts,
            ),
            isNull(verificationCodes.usedAt),
            gt(
              verificationCodes.expiresAt,
              new Date(),
            ),
            lt(
              verificationCodes.attempts,
              MAX_ATTEMPTS,
            ),
          ),
        )
        .returning({
          id: verificationCodes.id,
        })

      if (updated.length === 0) {
        return {
          success: false,
          message:
            'Verification code is invalid or expired',
        }
      }

      return {
        success: false,
        message: 'Incorrect verification code',
      }
    }

    // Claim OTP exactly once.
    const claimed = await tx
      .update(verificationCodes)
      .set({
        usedAt: new Date(),
      })
      .where(
        and(
          eq(verificationCodes.id, record.id),
          eq(
            verificationCodes.attempts,
            record.attempts,
          ),
          isNull(verificationCodes.usedAt),
          gt(
            verificationCodes.expiresAt,
            new Date(),
          ),
          lt(
            verificationCodes.attempts,
            MAX_ATTEMPTS,
          ),
        ),
      )
      .returning({
        id: verificationCodes.id,
      })

    if (claimed.length === 0) {
      return {
        success: false,
        message:
          'Verification code is invalid or expired',
      }
    }

    // Mark the current email as verified.
    const verifiedAt = new Date()

    const updatedUsers = await tx
      .update(users)
      .set({
        emailVerifiedAt: verifiedAt,
        updatedAt: verifiedAt,
      })
      .where(
        and(
          eq(users.id, userId),
          eq(users.email, user.email),
          isNull(users.emailVerifiedAt),
        ),
      )
      .returning({
        id: users.id,
      })

    if (updatedUsers.length === 0) {
      tx.rollback()
    }

    return {
      success: true,
      message: 'Email verified successfully',
    }
  })
}