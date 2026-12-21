import 'dotenv/config'
import { describe, it, expect, vi, beforeEach } from 'vitest'

import { hashOtp } from '../../../shared/security/otp.js'

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  isEmailConfigured: vi.fn(),
  sendOtpEmail: vi.fn(),
}))

const tx = vi.hoisted(() => ({
  select: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
  rollback: vi.fn(),
}))

vi.mock('../../../config/database.js', () => ({
  db: {
    transaction: mocks.transaction,
  },
}))

vi.mock('../services/email.service.js', () => ({
  sendOtpEmail: mocks.sendOtpEmail,
  isEmailConfigured: mocks.isEmailConfigured,
}))

import {
  createEmailVerification,
  verifyEmailCode,
} from '../services/email-verification.service.js'

const USER = {
  id: 'test-user-123',
  email: 'test@hopomo.com',
  emailVerifiedAt: null,
}

const MAX_ATTEMPTS = 5
const PURPOSE = 'email_verification'

function codeRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: 'test-code-123',
    userId: 'test-user-123',
    purpose: PURPOSE,
    codeHash: 'a'.repeat(64),
    expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    attempts: 0,
    usedAt: null,
    createdAt: new Date(),
    ...overrides,
  }
}

// Builds a Drizzle select chain: select().from().where().orderBy().limit(1)
// Returns the object that tx.select() must return: { from: ... }
function selectChain(results: unknown[]) {
  const limit = vi.fn().mockResolvedValue(results)
  const orderBy = vi.fn().mockReturnValue({ limit })
  const where = vi.fn().mockReturnValue({ orderBy, limit })
  const from = vi.fn().mockReturnValue({ where })
  const select = vi.fn().mockReturnValue({ from })
  return { select, from, where, orderBy, limit }
}

// Builds a Drizzle update chain: update().set().where()[.returning()]
function updateChain() {
  const returning = vi.fn().mockResolvedValue([])
  const where = vi.fn().mockReturnValue({ returning })
  const set = vi.fn().mockReturnValue({ where, returning })
  const update = vi.fn().mockReturnValue({ set, where, returning })
  return { update, set, where, returning }
}

// Builds a Drizzle insert chain: insert().values({})
// Returns the object tx.insert() must return.
function insertChain() {
  const values = vi.fn().mockResolvedValue(undefined)
  return { values }
}

describe('Email Verification Service', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.transaction.mockImplementation(async (callback) => callback(tx))
    mocks.isEmailConfigured.mockReturnValue(false)
    mocks.sendOtpEmail.mockResolvedValue({ success: true })
  })

  describe('createEmailVerification', () => {
    it('rejects when user does not exist', async () => {
      const { from } = selectChain([])
      tx.select.mockReturnValueOnce({ from })

      const result = await createEmailVerification('missing-user')

      expect(result.success).toBe(false)
      expect(result.message).toBe('User or email address not found')
    })

    it('rejects an already verified email', async () => {
      const { from } = selectChain([
        { ...USER, emailVerifiedAt: new Date() },
      ])
      tx.select.mockReturnValueOnce({ from })

      const result = await createEmailVerification('test-user-123')

      expect(result.success).toBe(false)
      expect(result.message).toBe('Email is already verified')
    })

    it('rejects a request during the resend cooldown', async () => {
      const { from: uFrom } = selectChain([USER])
      const { from: cFrom } = selectChain([
        codeRecord({ createdAt: new Date() }),
      ])
      tx.select.mockReturnValueOnce({ from: uFrom }).mockReturnValueOnce({ from: cFrom })

      const result = await createEmailVerification('test-user-123')

      expect(result.success).toBe(false)
      expect(result.message).toBe('Please wait before requesting another code')
      expect(tx.insert).not.toHaveBeenCalled()
    })

    it('creates a code and reports successful email delivery', async () => {
      mocks.isEmailConfigured.mockReturnValue(true)

      const { from: uFrom } = selectChain([USER])
      const { from: cFrom } = selectChain([])
      const invUpdate = updateChain()
      const { values: ins } = insertChain()

      tx.select.mockReturnValueOnce({ from: uFrom }).mockReturnValueOnce({ from: cFrom })
      tx.update.mockReturnValueOnce(invUpdate)
      tx.insert.mockReturnValueOnce({ values: ins })

      const result = await createEmailVerification('test-user-123')

      expect(result.success).toBe(true)
      expect(result.emailSent).toBe(true)
      expect(result.message).toBe('Verification code sent')
      expect(mocks.sendOtpEmail).toHaveBeenCalledWith({
        to: USER.email,
        code: expect.any(String),
      })
    })

    it('creates a code without delivery when email is not configured', async () => {
      mocks.isEmailConfigured.mockReturnValue(false)

      const { from: uFrom } = selectChain([USER])
      const { from: cFrom } = selectChain([])
      const invUpdate = updateChain()
      const { values: ins } = insertChain()

      tx.select.mockReturnValueOnce({ from: uFrom }).mockReturnValueOnce({ from: cFrom })
      tx.update.mockReturnValueOnce(invUpdate)
      tx.insert.mockReturnValueOnce({ values: ins })

      const result = await createEmailVerification('test-user-123')

      expect(result.success).toBe(true)
      expect(result.emailSent).toBe(false)
      expect(result.message).toBe(
        'Verification code created (email not configured)',
      )
      expect(mocks.isEmailConfigured).toHaveBeenCalled()
      // The unconfigured email service is a no-op that still resolves
      // successfully, so delivery is reported as not sent.
      expect(mocks.sendOtpEmail).toHaveBeenCalled()
    })

    it('invalidates the OTP and allows an immediate retry when configured delivery fails', async () => {
      mocks.isEmailConfigured.mockReturnValue(true)
      mocks.sendOtpEmail
        .mockResolvedValueOnce({ success: false, error: 'Provider error' })
        .mockResolvedValueOnce({ success: true })

      const { from: uFrom1 } = selectChain([USER])
      const { from: cFrom1 } = selectChain([])
      const invUpdate1 = updateChain()
      const { values: ins1 } = insertChain()
      const invUpdate2 = updateChain()

      const { from: uFrom2 } = selectChain([USER])
      const { from: cFrom2 } = selectChain([])
      const invUpdate3 = updateChain()
      const { values: ins2 } = insertChain()

      tx.select
        .mockReturnValueOnce({ from: uFrom1 })
        .mockReturnValueOnce({ from: cFrom1 })
        .mockReturnValueOnce({ from: uFrom2 })
        .mockReturnValueOnce({ from: cFrom2 })
      tx.update
        .mockReturnValueOnce(invUpdate1)
        .mockReturnValueOnce(invUpdate2)
        .mockReturnValueOnce(invUpdate3)
      tx.insert.mockReturnValueOnce({ values: ins1 }).mockReturnValueOnce({ values: ins2 })

      // First attempt: configured delivery fails.
      const first = await createEmailVerification('test-user-123')

      expect(first.success).toBe(false)
      expect(first.emailSent).toBe(false)
      expect(first.message).toBe(
        'Verification code created but could not be sent. Please try again.',
      )
      expect(tx.update).toHaveBeenCalledTimes(2)

      // The failed-delivery code is no longer active (usedAt set), so the
      // 60-second cooldown does not block an immediate retry.
      const second = await createEmailVerification('test-user-123')

      expect(second.success).toBe(true)
      expect(second.emailSent).toBe(true)
      expect(second.message).toBe('Verification code sent')
    })
  })

  describe('verifyEmailCode', () => {
    it('rejects when user does not exist', async () => {
      const { from } = selectChain([])
      tx.select.mockReturnValueOnce({ from })

      const result = await verifyEmailCode('missing-user', '123456')

      expect(result.success).toBe(false)
      expect(result.message).toBe('User or email address not found')
    })

    it('rejects an already verified email', async () => {
      const { from } = selectChain([
        { ...USER, emailVerifiedAt: new Date() },
      ])
      tx.select.mockReturnValueOnce({ from })

      const result = await verifyEmailCode('test-user-123', '123456')

      expect(result.success).toBe(false)
      expect(result.message).toBe('Email is already verified')
    })

    it('rejects when no active verification code exists', async () => {
      const { from: uFrom } = selectChain([USER])
      const { from: cFrom } = selectChain([])
      tx.select.mockReturnValueOnce({ from: uFrom }).mockReturnValueOnce({ from: cFrom })

      const result = await verifyEmailCode('test-user-123', '123456')

      expect(result.success).toBe(false)
      expect(result.message).toBe(
        'Verification code is invalid or expired',
      )
    })

    it('verifies a correct code and marks the email as verified', async () => {
      const record = codeRecord({
        codeHash: hashOtp('123456', PURPOSE, USER.id, USER.email),
      })

      const { from: uFrom } = selectChain([USER])
      const { from: cFrom } = selectChain([record])
      const claimUpdate = updateChain()
      const userUpdate = updateChain()

      claimUpdate.returning.mockResolvedValueOnce([{ id: record.id }])
      userUpdate.returning.mockResolvedValueOnce([{ id: USER.id }])

      tx.select.mockReturnValueOnce({ from: uFrom }).mockReturnValueOnce({ from: cFrom })
      tx.update.mockReturnValueOnce(claimUpdate).mockReturnValueOnce(userUpdate)

      const result = await verifyEmailCode('test-user-123', '123456')

      expect(result.success).toBe(true)
      expect(result.message).toBe('Email verified successfully')
    })

    it('rejects when maximum verification attempts are reached', async () => {
      const { from: uFrom } = selectChain([USER])
      const { from: cFrom } = selectChain([
        codeRecord({ attempts: MAX_ATTEMPTS }),
      ])
      tx.select.mockReturnValueOnce({ from: uFrom }).mockReturnValueOnce({ from: cFrom })

      const result = await verifyEmailCode('test-user-123', '123456')

      expect(result.success).toBe(false)
      expect(result.message).toBe('Maximum verification attempts reached')
      expect(tx.update).not.toHaveBeenCalled()
    })
  })
})
