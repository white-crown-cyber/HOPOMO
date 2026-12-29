import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  select: vi.fn(),
  transaction: vi.fn(),
  createSession: vi.fn(),
  getToken: vi.fn(),
  verifyIdToken: vi.fn(),
}))

vi.mock('../../../config/database.js', () => ({
  db: {
    select: mocks.select,
    transaction: mocks.transaction,
  },
}))

vi.mock('../services/session.service.js', () => ({
  createSession: mocks.createSession,
}))

vi.mock('google-auth-library', () => ({
  OAuth2Client: class {
    getToken = mocks.getToken
    verifyIdToken = mocks.verifyIdToken
    generateAuthUrl = vi.fn(() => 'https://accounts.google.com/test')
  },
}))

import {
  isGoogleConfigured,
  loginWithGoogle,
} from '../services/google-oauth.service.js'

// Each select(...) call in the service returns the next prepared rows.
function queueSelectResults(...results: unknown[][]) {
  for (const rows of results) {
    mocks.select.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => rows,
        }),
      }),
    })
  }
}

function googlePayload(overrides: Record<string, unknown> = {}) {
  return {
    sub: 'google-user-1',
    email: 'Person@Example.com',
    email_verified: true,
    name: 'Test Person',
    picture: 'https://example.com/photo.png',
    ...overrides,
  }
}

describe('Google sign-in service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.select.mockReset()

    process.env.GOOGLE_CLIENT_ID = 'test-client-id'
    process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret'
    process.env.GOOGLE_CALLBACK_URL =
      'http://localhost:4000/api/auth/google/callback'

    mocks.getToken.mockResolvedValue({
      tokens: { id_token: 'fake-id-token' },
    })
    mocks.verifyIdToken.mockResolvedValue({
      getPayload: () => googlePayload(),
    })
    mocks.createSession.mockResolvedValue('session-token')
    mocks.transaction.mockImplementation(async (callback) =>
      callback({
        insert: () => ({ values: async () => undefined }),
      }),
    )
  })

  it('reports whether Google settings exist', () => {
    expect(isGoogleConfigured()).toBe(true)

    delete process.env.GOOGLE_CLIENT_SECRET
    expect(isGoogleConfigured()).toBe(false)
  })

  it('throws only when Google is used without settings', async () => {
    delete process.env.GOOGLE_CLIENT_ID

    await expect(loginWithGoogle('code')).rejects.toThrow(
      'Google OAuth environment variables are missing',
    )
  })

  it('fails when Google returns no ID token', async () => {
    mocks.getToken.mockResolvedValue({ tokens: {} })

    const result = await loginWithGoogle('code')

    expect(result).toMatchObject({
      success: false,
      reason: 'no_id_token',
    })
    expect(mocks.createSession).not.toHaveBeenCalled()
  })

  it('rejects an unverified Google email', async () => {
    mocks.verifyIdToken.mockResolvedValue({
      getPayload: () => googlePayload({ email_verified: false }),
    })

    const result = await loginWithGoogle('code')

    expect(result).toMatchObject({
      success: false,
      reason: 'email_not_verified',
    })
    expect(mocks.select).not.toHaveBeenCalled()
    expect(mocks.createSession).not.toHaveBeenCalled()
  })

  it('signs in a person who already linked this Google account', async () => {
    queueSelectResults([{ userId: 'existing-user' }], [{ suspendedAt: null }])

    const result = await loginWithGoogle('code')

    expect(result).toEqual({
      success: true,
      sessionToken: 'session-token',
    })
    expect(mocks.createSession).toHaveBeenCalledWith('existing-user')
    expect(mocks.transaction).not.toHaveBeenCalled()
  })

  it('refuses a suspended account', async () => {
    queueSelectResults([{ userId: 'existing-user' }], [{ suspendedAt: new Date() }])

    expect(await loginWithGoogle('code')).toMatchObject({ success: false, reason: 'suspended' })
    expect(mocks.createSession).not.toHaveBeenCalled()
  })

  it('does not merge into an existing account with the same email', async () => {
    queueSelectResults(
      [], // no linked Google account
      [{ id: 'password-user' }], // email already belongs to another account
    )

    const result = await loginWithGoogle('code')

    expect(result).toMatchObject({
      success: false,
      reason: 'email_exists',
    })
    expect(mocks.transaction).not.toHaveBeenCalled()
    expect(mocks.createSession).not.toHaveBeenCalled()
  })

  it('creates a new account for a new Google person', async () => {
    queueSelectResults(
      [], // no linked Google account
      [], // email is free
      [], // generated username is free
    )

    const result = await loginWithGoogle('code')

    expect(result).toEqual({
      success: true,
      sessionToken: 'session-token',
    })
    expect(mocks.transaction).toHaveBeenCalledOnce()
    expect(mocks.createSession).toHaveBeenCalledOnce()
  })

  it('gives up when no free username can be found', async () => {
    mocks.select.mockReset()
    queueSelectResults([], [])
    for (let i = 0; i < 10; i++) {
      queueSelectResults([{ id: 'taken' }])
    }

    const result = await loginWithGoogle('code')

    expect(result).toMatchObject({
      success: false,
      reason: 'username_unavailable',
    })
    expect(mocks.transaction).not.toHaveBeenCalled()
  })
})