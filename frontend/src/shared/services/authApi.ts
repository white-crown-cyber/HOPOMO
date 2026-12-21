// HOPOMO Authentication API Service
// Handles login, registration, logout and sessions.

const API = (
  (import.meta.env.VITE_API_URL as string | undefined) ??
  'http://localhost:4000'
).replace(/\/+$/, '')

export interface AccountUser {
  id: string
  username: string
  displayName: string
  email: string | null
  avatarUrl: string | null
  bio: string | null
  emailVerifiedAt: string | null
}

export const googleSignInUrl = `${API}/api/auth/google`

export const NETWORK_MESSAGE =
  'Could not reach the server. Check your connection and try again.'

interface Reply {
  ok: boolean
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
    const response = await fetch(`${API}${path}`, {
      ...init,
      credentials: 'include',
      signal: controller.signal,
    })

    const data = (await response.json().catch(() => ({}))) as Reply['data']

    return {
      ok: response.ok,
      data,
    }
  } catch {
    return {
      ok: false,
      data: {
        message: NETWORK_MESSAGE,
      },
    }
  } finally {
    window.clearTimeout(timer)
  }
}

function postJson(path: string, body: unknown) {
  return call(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
}

// Get current authenticated user
export async function fetchMe(): Promise<AccountUser | null> {
  const reply = await call('/api/auth/me', {}, 5000)

  return reply.ok
    ? (reply.data.user ?? null)
    : null
}

// Check backend connection
export async function checkServer(): Promise<boolean> {
  const reply = await call(
    '/api/health',
    { cache: 'no-store' },
    4000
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