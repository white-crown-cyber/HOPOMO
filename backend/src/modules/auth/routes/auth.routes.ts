import { Router } from 'express'

import { registerUser } from '../services/registration.service.js'
import { loginUser } from '../services/login.service.js'
import {
  revokeSession,
  SESSION_COOKIE_NAME,
} from '../services/session.service.js'
import { verifyEmailCode } from '../services/email-verification.service.js'
import { requireAuth } from '../middleware/auth.middleware.js'

export const authRouter = Router()

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: 7 * 24 * 60 * 60 * 1000,
}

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

authRouter.get('/me', requireAuth, (request, response) => {
  response.json({
    success: true,
    user: request.user,
  })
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
  (_request, response) => {
    response.status(503).json({
      success: false,
      message: 'Email delivery is not configured yet',
    })
  },
)
