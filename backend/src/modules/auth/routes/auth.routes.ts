import { randomBytes, timingSafeEqual } from 'node:crypto'
import { Router } from 'express'

import { registerUser } from '../services/registration.service.js'
import { loginUser } from '../services/login.service.js'
import {
  revokeSession,
  SESSION_COOKIE_NAME,
} from '../services/session.service.js'
import {
  verifyEmailCode,
  createEmailVerification,
} from '../services/email-verification.service.js'
import { requestPasswordReset, resetPassword } from '../services/password-reset.service.js'
import { changePassword, labelSession, listDevices, signOutDevice } from '../services/security.service.js'
import { getProfileExtras, updateProfile } from '../services/profile.service.js'
import { requireAuth, requireVerified } from '../middleware/auth.middleware.js'
import {
  getGoogleAuthorizationUrl,
  isGoogleConfigured,
  loginWithGoogle,
} from '../services/google-oauth.service.js'

import { deleteAccount, hasPassword, revokeAllSessions } from '../services/account.service.js'

export const authRouter = Router()

// Where the browser is sent after Google sign-in (set FRONTEND_URL in .env).
const frontendUrl =
  (process.env.FRONTEND_URL ?? 'http://localhost:5173').replace(/\/+$/, '') +
  '/'

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: 7 * 24 * 60 * 60 * 1000,
}

const googleStateCookie = 'hopomo_google_state'

const stateCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/api/auth/google/callback',
  maxAge: 10 * 60 * 1000,
}

authRouter.get('/google', (_request, response) => {
  if (!isGoogleConfigured()) {
    response.redirect(`${frontendUrl}?auth_error=google_unavailable`)
    return
  }

  const state = randomBytes(32).toString('hex')

  response.cookie(googleStateCookie, state, stateCookieOptions)
  response.redirect(getGoogleAuthorizationUrl(state))
})

authRouter.get('/google/callback', async (request, response) => {
  const receivedState = request.query.state
  const savedState = request.cookies?.[googleStateCookie]
  const code = request.query.code

  response.clearCookie(googleStateCookie, {
    ...stateCookieOptions,
    maxAge: undefined,
  })

  if (
    typeof receivedState !== 'string' ||
    typeof savedState !== 'string' ||
    receivedState.length !== savedState.length ||
    !timingSafeEqual(
      Buffer.from(receivedState),
      Buffer.from(savedState),
    )
  ) {
    response.redirect(`${frontendUrl}?auth_error=invalid_state`)
    return
  }

  if (typeof code !== 'string') {
    response.redirect(`${frontendUrl}?auth_error=google_cancelled`)
    return
  }

  try {
    const result = await loginWithGoogle(code)

    if (!result.success) {
      const errorCode =
        result.reason === 'suspended'
          ? 'suspended'
          : result.reason === 'email_exists'
          ? 'email_exists'
          : 'google_login_failed'

      response.redirect(`${frontendUrl}?auth_error=${errorCode}`)
      return
    }

    await labelSession(result.sessionToken, request.get('user-agent')).catch(() => {})
    response.cookie(
      SESSION_COOKIE_NAME,
      result.sessionToken,
      cookieOptions,
    )

    response.redirect(`${frontendUrl}?auth=success`)
  } catch (error) {
    console.error('Google authentication failed:', error)
    response.redirect(`${frontendUrl}?auth_error=google_login_failed`)
  }
})

authRouter.post('/register', async (request, response) => {
  try {
    const { username, displayName, email, password } = request.body ?? {}

    if (
      typeof username !== 'string' ||
      typeof displayName !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string'
    ) {
      response.status(400).json({
        success: false,
        message: 'Invalid registration data',
      })
      return
    }

    const result = await registerUser({
      username,
      displayName,
      email,
      password,
    })

    response.status(result.success ? 201 : 400).json(result)
  } catch (error) {
    console.error('Registration failed:', error)
    response.status(500).json({
      success: false,
      message: 'Unable to create account',
    })
  }
})

authRouter.post('/forgot-password', (request, response) => {
  const { email } = request.body ?? {}
  if (typeof email !== 'string' || !email.trim()) {
    response.status(400).json({ success: false, message: 'Email is required' })
    return
  }

  // Answer at once and the same way for every email; the mail goes out in the background.
  void requestPasswordReset(email).catch((error) => console.error('Password reset request failed:', error))
  response.json({ success: true })
})

authRouter.post('/reset-password', async (request, response) => {
  try {
    const { email, code, password } = request.body ?? {}
    if (typeof email !== 'string' || typeof code !== 'string' || typeof password !== 'string') {
      response.status(400).json({ success: false, message: 'Invalid request' })
      return
    }

    const result = await resetPassword(email, code, password)
    response.status(result.success ? 200 : 400).json(result)
  } catch (error) {
    console.error('Password reset failed:', error)
    response.status(500).json({ success: false, message: 'Unable to reset password' })
  }
})

authRouter.post('/login', async (request, response) => {
  try {
    const { identifier, password } = request.body ?? {}

    if (
      typeof identifier !== 'string' ||
      typeof password !== 'string'
    ) {
      response.status(400).json({
        success: false,
        message: 'Email/username and password are required',
      })
      return
    }

    const result = await loginUser({ identifier, password })

    if (!result.success || !result.sessionToken) {
      response.status(401).json({
        success: false,
        message: result.message,
      })
      return
    }

    await labelSession(result.sessionToken, request.get('user-agent')).catch(() => {})
    response.cookie(
      SESSION_COOKIE_NAME,
      result.sessionToken,
      cookieOptions,
    )

    response.json({
      success: true,
      message: result.message,
      userId: result.userId,
    })
  } catch (error) {
    console.error('Login failed:', error)
    response.status(500).json({
      success: false,
      message: 'Unable to login',
    })
  }
})

authRouter.post('/logout', async (request, response) => {
  try {
    const token = request.cookies?.[SESSION_COOKIE_NAME]

    if (typeof token === 'string') {
      await revokeSession(token)
    }

    response.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    })

    response.json({
      success: true,
      message: 'Logged out successfully',
    })
  } catch (error) {
    console.error('Logout failed:', error)
    response.status(500).json({
      success: false,
      message: 'Unable to logout',
    })
  }
})

authRouter.get('/me', requireAuth, async (request, response) => {
  try {
    // Banner and location are read only here, so other requests stay light.
    const extras = await getProfileExtras(request.user!.id)
    response.json({
      success: true,
      user: { ...request.user, ...extras },
    })
  } catch (error) {
    console.error('Loading profile failed:', error)
    response.status(500).json({ success: false, message: 'Unable to load profile' })
  }
})

authRouter.patch('/me', requireAuth, requireVerified, async (request, response) => {
  try {
    const { username, displayName, bio, avatarUrl, bannerUrl, location } = request.body ?? {}

    const optional = (v: unknown) => v === undefined || v === null || typeof v === 'string'
    if (
      typeof username !== 'string' || typeof displayName !== 'string' || typeof bio !== 'string' ||
      !optional(avatarUrl) || !optional(bannerUrl) || !optional(location)
    ) {
      response.status(400).json({ success: false, message: 'Invalid profile data' })
      return
    }

    // The account comes from the session, never from the request body.
    const result = await updateProfile(request.user!.id, {
      username, displayName, bio, avatarUrl, bannerUrl, location,
    })
    if (!result.success) {
      response.status(result.status).json({ success: false, message: result.message })
      return
    }

    response.json({ success: true })
  } catch (error) {
    console.error('Profile update failed:', error)
    response.status(500).json({ success: false, message: 'Unable to save profile' })
  }
})

authRouter.post(
  '/verify-email',
  requireAuth,
  async (request, response) => {
    try {
      const { code } = request.body ?? {}

      if (typeof code !== 'string') {
        response.status(400).json({
          success: false,
          message: 'Verification code is required',
        })
        return
      }

      const result = await verifyEmailCode(request.user!.id, code)
      response.status(result.success ? 200 : 400).json(result)
    } catch (error) {
      console.error('Email verification failed:', error)
      response.status(500).json({
        success: false,
        message: 'Unable to verify email',
      })
    }
  },
)

authRouter.post(
  '/resend-verification',
  requireAuth,
  async (request, response) => {
    try {
      const result = await createEmailVerification(request.user!.id)
      response.status(result.success ? 200 : 400).json(result)
    } catch {
      console.error('Resend verification failed: internal error')
      response.status(500).json({
        success: false,
        message: 'Unable to resend verification code',
      })
    }
  },
)

const clearSessionCookie = (response: import('express').Response) =>
  response.clearCookie(SESSION_COOKIE_NAME, { ...cookieOptions, maxAge: undefined })

authRouter.post('/logout-all', requireAuth, async (request, response) => {
  try {
    await revokeAllSessions(request.user!.id)
    clearSessionCookie(response)
    response.json({ success: true })
  } catch (error) {
    console.error('Sign out everywhere failed:', error)
    response.status(500).json({ success: false, message: 'Unable to sign out. Please try again.' })
  }
})

const sessionToken = (request: import('express').Request) => String(request.cookies?.[SESSION_COOKIE_NAME] ?? '')
const failed = (response: import('express').Response, what: string, error: unknown) => {
  console.error(`${what} failed:`, error)
  response.status(500).json({ success: false, message: 'Something went wrong. Please try again.' })
}

authRouter.post('/change-password', requireAuth, async (request, response) => {
  try {
    const problem = await changePassword(request.user!.id, sessionToken(request), request.body?.current, request.body?.next)
    if (problem) { response.status(400).json({ success: false, message: problem }); return }
    response.json({ success: true })
  } catch (error) { failed(response, 'Password change', error) }
})

authRouter.get('/devices', requireAuth, async (request, response) => {
  try {
    response.json({ success: true, devices: await listDevices(request.user!.id, sessionToken(request), request.get('user-agent')) })
  } catch (error) { failed(response, 'Device list', error) }
})

authRouter.delete('/devices/:sessionId', requireAuth, async (request, response) => {
  try {
    const ok = await signOutDevice(request.user!.id, sessionToken(request), request.params.sessionId)
    response.status(ok ? 200 : 400).json(ok ? { success: true } : { success: false, message: 'That could not be done.' })
  } catch (error) { failed(response, 'Device sign out', error) }
})

authRouter.get('/account', requireAuth, async (request, response) => {
  try {
    response.json({ success: true, hasPassword: await hasPassword(request.user!.id) })
  } catch (error) {
    console.error('Account check failed:', error)
    response.status(500).json({ success: false, message: 'Something went wrong. Please try again.' })
  }
})

authRouter.post('/delete-account', requireAuth, async (request, response) => {
  try {
    if ((await deleteAccount(request.user!.id, request.body?.confirm)) === 'wrong') {
      response.status(400).json({ success: false, message: 'That does not match. Your account was not deleted.' })
      return
    }
    clearSessionCookie(response)
    response.json({ success: true })
  } catch (error) {
    console.error('Delete account failed:', error)
    response.status(500).json({ success: false, message: 'Unable to delete the account. Please try again.' })
  }
})
