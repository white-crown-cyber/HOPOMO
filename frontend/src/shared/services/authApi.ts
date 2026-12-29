// HOPOMO Authentication API Service
// Handles login, registration, logout and sessions.
// Uses Vite proxy to avoid CORS issues and environment-specific URLs.

export interface AccountUser {
  id: string
  username: string
  displayName: string
  email: string | null
  avatarUrl: string | null
  bio: string | null
  bannerUrl?: string | null
  location?: string | null
  emailVerifiedAt: string | null
  verified?: boolean
  role?: 'admin' | null
}

export const googleSignInUrl = '/api/auth/google'

export const NETWORK_MESSAGE =
  'Could not reach the server. Check your connection and try again.'

interface Reply {
  ok: boolean
  status: number
  data: {
    message?: string
    user?: AccountUser
  }
}

async function call(
  path: string,
  init: RequestInit = {},
  timeoutMs = 8000
): Promise<Reply> {
  const controller = new AbortController()

  const timer = window.setTimeout(
    () => controller.abort(),
    timeoutMs
  )

  try {
    const response = await fetch(path, {
      ...init,
      credentials: 'include',
      signal: controller.signal,
    })

    const data = (await response.json().catch(() => ({}))) as Reply['data']

    return {
      ok: response.ok,
      status: response.status,
      data,
    }
  } catch {
    return {
      ok: false,
      status: 0,
      data: {
        message: NETWORK_MESSAGE,
      },
    }
  } finally {
    window.clearTimeout(timer)
  }
}

// Writes get longer than reads: password hashing and email can be slow.
function sendJson(method: 'POST' | 'PATCH', path: string, body: unknown) {
  return call(path, {
    method,
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  }, 20000)
}

function postJson(path: string, body: unknown) {
  return sendJson('POST', path, body)
}

// Save the signed-in user's name, Signature ID and bio.
export async function updateProfile(input: {
  username: string
  displayName: string
  bio: string
  avatarUrl: string | null
  bannerUrl: string | null
  location: string | null
}): Promise<string | null> {
  const reply = await sendJson('PATCH', '/api/auth/me', input)

  return reply.ok
    ? null
    : (reply.data.message ?? 'Could not save your Signature.')
}

// Get current authenticated user.
// Returns the user when authenticated. Returns `null` only when the server
// explicitly says the session is invalid/expired (HTTP 401/403). Returns
// `undefined` on transient failures (network error, timeout, 5xx) so callers
// can avoid flipping a valid session to "signed out".
export async function fetchMe(): Promise<AccountUser | null | undefined> {
  const reply = await call('/api/auth/me', {}, 5000)

  if (reply.ok) {
    return reply.data.user ?? null
  }
  // Genuine session invalidation: server reached us and said no.
  if (reply.status === 401 || reply.status === 403) {
    return null
  }
  // Transient failure (network, timeout, 5xx): cannot determine auth state.
  return undefined
}

// Check backend connection
export async function checkServer(): Promise<boolean> {
  const reply = await call(
    '/api/health',
    { cache: 'no-store' },
    15000
  )

  return reply.ok
}

// Login
export async function login(
  identifier: string,
  password: string
): Promise<string | null> {
  const reply = await postJson('/api/auth/login', {
    identifier,
    password,
  })

  return reply.ok
    ? null
    : (reply.data.message ?? 'Could not sign in.')
}

export async function forgotPassword(email: string): Promise<string | null> {
  const reply = await postJson('/api/auth/forgot-password', { email })
  return reply.ok ? null : (reply.data.message ?? 'Could not send the code.')
}

export async function resetPassword(email: string, code: string, password: string): Promise<string | null> {
  const reply = await postJson('/api/auth/reset-password', { email, code, password })
  return reply.ok ? null : (reply.data.message ?? 'Could not change the password.')
}

// Register account
export async function register(input: {
  username: string
  displayName: string
  email: string
  password: string
}): Promise<string | null> {
  const reply = await postJson('/api/auth/register', input)

  return reply.ok
    ? null
    : (reply.data.message ?? 'Could not create the account.')
}

// Logout
export async function logout(): Promise<string | null> {
  const reply = await call('/api/auth/logout', {
    method: 'POST',
  })

  return reply.ok
    ? null
    : (reply.data.message ?? 'Could not sign out.')
}

// Verify email with OTP code
export async function verifyEmailCode(code: string): Promise<string | null> {
  const reply = await postJson('/api/auth/verify-email', { code })

  return reply.ok
    ? null
    : (reply.data.message ?? 'Could not verify email.')
}

// Resend verification email
export async function resendVerification(): Promise<string | null> {
  const reply = await call('/api/auth/resend-verification', {
    method: 'POST',
  })

  return reply.ok
    ? null
    : (reply.data.message ?? 'Could not resend verification code.')
}