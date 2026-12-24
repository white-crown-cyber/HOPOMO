
import 'dotenv/config'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  select: vi.fn(),
  from: vi.fn(),
  where: vi.fn(),
  limit: vi.fn(),
  orderBy: vi.fn(),
  values: vi.fn(),
  returning: vi.fn(),
  set: vi.fn(),
  update: vi.fn(),
  insert: vi.fn(),
  transaction: vi.fn(),
  hashPassword: vi.fn(),
  createEmailVerification: vi.fn(),
  isEmailConfigured: vi.fn(),
}))

vi.mock('../../../config/database.js', () => ({
  db: {
    select: mocks.select,
    transaction: mocks.transaction,
  },
}))

vi.mock('../../../shared/security/password.js', () => ({
  hashPassword: mocks.hashPassword,
}))

vi.mock('../services/email-verification.service.js', () => ({
  createEmailVerification: mocks.createEmailVerification,
}))

vi.mock('../services/email.service.js', () => ({
  isEmailConfigured: mocks.isEmailConfigured,
}))

import { registerUser } from '../services/registration.service.js'

const validInput = {
  username: 'white_crown',
  displayName: 'White Crown',
  email: 'white@example.com',
  password: 'StrongPassword123',
}

// A chainable query mock matching the drizzle call shape used by
// createEmailVerification and registerUser.
const queryMock = {
  limit: mocks.limit,
  orderBy: mocks.orderBy,
}

const updateQueryMock = {
  set: mocks.set,
  where: mocks.where,
  returning: mocks.returning,
}

function defaultSelectMock() {
  mocks.select.mockReturnValue({
    from: mocks.from,
  })

  mocks.from.mockReturnValue({
    where: mocks.where,
  })

  mocks.where.mockReturnValue(queryMock)
  mocks.orderBy.mockReturnValue(queryMock)
}

describe('Registration Service', () => {
  beforeEach(() => {
    vi.resetAllMocks()

    defaultSelectMock()

    mocks.limit.mockResolvedValue([])

    mocks.hashPassword.mockResolvedValue('hashed-password')

    mocks.createEmailVerification.mockResolvedValue({
      success: true,
      message: 'Verification code sent',
      emailSent: true,
    })
    mocks.isEmailConfigured.mockReturnValue(true)

    mocks.transaction.mockImplementation(async (callback) => {
      const tx = {
        insert: mocks.insert,
        update: mocks.update,
        select: mocks.select,
      }

      mocks.insert.mockReturnValue({
        values: async () => undefined,
      })

      mocks.update.mockReturnValue(updateQueryMock)
      mocks.set.mockReturnValue(updateQueryMock)

      return callback(tx)
    })
  })

  it('should reject an invalid username', async () => {
    const result = await registerUser({
      ...validInput,
      username: 'ab',
    })

    expect(result.success).toBe(false)
    expect(mocks.select).not.toHaveBeenCalled()
  })

  it('should reject an invalid display name', async () => {
    const result = await registerUser({
      ...validInput,
      displayName: 'A',
    })

    expect(result.success).toBe(false)
    expect(mocks.select).not.toHaveBeenCalled()
  })

  it('should reject an invalid email', async () => {
    const result = await registerUser({
      ...validInput,
      email: 'invalid-email',
    })

    expect(result.success).toBe(false)
    expect(mocks.select).not.toHaveBeenCalled()
  })

  it('should reject a short password', async () => {
    const result = await registerUser({
      ...validInput,
      password: '1234567',
    })

    expect(result.success).toBe(false)
    expect(mocks.select).not.toHaveBeenCalled()
  })

  it('should reject a password exceeding 72 bytes', async () => {
    const result = await registerUser({
      ...validInput,
      password: 'a'.repeat(73),
    })

    expect(result.success).toBe(false)
    expect(mocks.select).not.toHaveBeenCalled()
  })

  it('should register a user with valid input and trigger email verification', async () => {
    mocks.limit
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        id: 'new-user-id',
        email: 'white@example.com',
        emailVerifiedAt: null,
      }])
      .mockResolvedValueOnce([])

    mocks.createEmailVerification.mockResolvedValueOnce({
      success: true,
      message: 'Verification code sent',
      emailSent: true,
    })

    const result = await registerUser(validInput)

    expect(result.success).toBe(true)
    expect(result.userId).toBeDefined()
    expect(result.message).toBe('Account created successfully')
    expect(mocks.hashPassword).toHaveBeenCalledWith(validInput.password)
    expect(mocks.transaction).toHaveBeenCalledTimes(1)
  })

  it('should still succeed in registration when configured email verification delivery fails', async () => {
    mocks.limit
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        id: 'new-user-id',
        email: 'white@example.com',
        emailVerifiedAt: null,
      }])
      .mockResolvedValueOnce([])

    mocks.createEmailVerification.mockResolvedValueOnce({
      success: false,
      message: 'Verification code created but could not be sent. Please try again.',
      emailSent: false,
    })

    const result = await registerUser(validInput)

    expect(result.success).toBe(true)
    expect(result.message).toBe('Account created successfully')
    expect(result.userId).toBeDefined()
  })
  it('should reject an existing username or email', async () => {
    mocks.select.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [{ id: 'existing-user-id' }],
        }),
      }),
    })

    const result = await registerUser(validInput)

    expect(result.success).toBe(false)
    expect(result.message).toBe('Username or email already exists')
    expect(mocks.hashPassword).not.toHaveBeenCalled()
    expect(mocks.transaction).not.toHaveBeenCalled()
  })
})
