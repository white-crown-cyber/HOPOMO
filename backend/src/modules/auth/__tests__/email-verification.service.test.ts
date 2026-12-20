import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => {
  const limit = vi.fn()
  const where = vi.fn()
  const orderBy = vi.fn()
  const from = vi.fn()
  const select = vi.fn()
  const transaction = vi.fn()
  const values = vi.fn()
  const insert = vi.fn()
  const returning = vi.fn()
  const set = vi.fn()
  const update = vi.fn()

  const query = { limit, orderBy }
  const updateQuery = { set, where, returning }

  const tx = {
    select,
    insert,
    update,
    rollback: vi.fn(),
  }

  return {
    limit,
    where,
    orderBy,
    from,
    select,
    transaction,
    values,
    insert,
    returning,
    set,
    update,
    query,
    updateQuery,
    tx,
  }
})

vi.mock('../../../config/database.js', () => ({
  db: {
    transaction: mocks.transaction,
  },
}))

import {
  createEmailVerification,
  verifyEmailCode,
} from '../services/email-verification.service.js'

describe('Email Verification Service', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    mocks.transaction.mockImplementation(
      async (callback) => callback(mocks.tx),
    )

    mocks.select.mockReturnValue({
      from: mocks.from,
    })

    mocks.from.mockReturnValue({
      where: mocks.where,
    })

    mocks.where.mockReturnValue(mocks.query)
    mocks.orderBy.mockReturnValue(mocks.query)

    mocks.insert.mockReturnValue({
      values: mocks.values,
    })

    mocks.update.mockReturnValue(mocks.updateQuery)
    mocks.set.mockReturnValue(mocks.updateQuery)
  })

  describe('createEmailVerification', () => {
    it('rejects when user does not exist', async () => {
      mocks.limit.mockResolvedValueOnce([])

      const result = await createEmailVerification('missing-user')

      expect(result.success).toBe(false)
      expect(result.message).toBe('User or email address not found')
    })

    it('rejects an already verified email', async () => {
      mocks.limit.mockResolvedValueOnce([{
        id: 'test-user-123',
        email: 'test@hopomo.com',
        emailVerifiedAt: new Date(),
      }])

      const result = await createEmailVerification('test-user-123')

      expect(result.success).toBe(false)
      expect(result.message).toBe('Email is already verified')
    })

    it('rejects a request during the resend cooldown', async () => {
      mocks.limit
        .mockResolvedValueOnce([{
          id: 'test-user-123',
          email: 'test@hopomo.com',
          emailVerifiedAt: null,
        }])
        .mockResolvedValueOnce([{
          createdAt: new Date(),
        }])

      const result = await createEmailVerification('test-user-123')

      expect(result.success).toBe(false)
      expect(result.message).toBe(
        'Please wait before requesting another code',
      )
    })
  })

  describe('verifyEmailCode', () => {
    it('rejects when user does not exist', async () => {
      mocks.limit.mockResolvedValueOnce([])

      const result = await verifyEmailCode('missing-user', '123456')

      expect(result.success).toBe(false)
      expect(result.message).toBe('User or email address not found')
    })

    it('rejects an already verified email', async () => {
      mocks.limit.mockResolvedValueOnce([{
        id: 'test-user-123',
        email: 'test@hopomo.com',
        emailVerifiedAt: new Date(),
      }])

      const result = await verifyEmailCode('test-user-123', '123456')

      expect(result.success).toBe(false)
      expect(result.message).toBe('Email is already verified')
    })

    it('rejects when no active verification code exists', async () => {
      mocks.limit
        .mockResolvedValueOnce([{
          id: 'test-user-123',
          email: 'test@hopomo.com',
          emailVerifiedAt: null,
        }])
        .mockResolvedValueOnce([])

      const result = await verifyEmailCode('test-user-123', '123456')

      expect(result.success).toBe(false)
      expect(result.message).toBe(
        'Verification code is invalid or expired',
      )
    })
  })
})
