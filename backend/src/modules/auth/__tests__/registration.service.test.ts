
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  select: vi.fn(),
  transaction: vi.fn(),
  hashPassword: vi.fn(),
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

import { registerUser } from '../services/registration.service.js'

const validInput = {
  username: 'white_crown',
  displayName: 'White Crown',
  email: 'white@example.com',
  password: 'StrongPassword123',
}

describe('Registration Service', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    mocks.select.mockReturnValue({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    })

    mocks.hashPassword.mockResolvedValue('hashed-password')

    mocks.transaction.mockImplementation(async (callback) => {
      const tx = {
        insert: () => ({
          values: async () => undefined,
        }),
      }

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

  it('should register a user with valid input', async () => {
    const result = await registerUser(validInput)

    expect(result.success).toBe(true)
    expect(result.userId).toBeDefined()
    expect(mocks.hashPassword).toHaveBeenCalledWith(validInput.password)
    expect(mocks.transaction).toHaveBeenCalledOnce()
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
