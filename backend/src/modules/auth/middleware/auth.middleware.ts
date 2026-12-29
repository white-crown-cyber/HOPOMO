import type { Request, Response, NextFunction } from 'express'

import {
  getSessionUser,
  SESSION_COOKIE_NAME,
} from '../services/session.service.js'

export type AuthenticatedUser = NonNullable<
  Awaited<ReturnType<typeof getSessionUser>>
>

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser
    }
  }
}

export async function requireAuth(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = request.cookies?.[SESSION_COOKIE_NAME]

    if (!token || typeof token !== 'string') {
      response.status(401).json({
        success: false,
        message: 'Authentication required',
      })
      return
    }

    const user = await getSessionUser(token)

    if (!user) {
      response.clearCookie(SESSION_COOKIE_NAME, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
      })

      response.status(401).json({
        success: false,
        message: 'Session is invalid or expired',
      })
      return
    }

    request.user = user
    next()
  } catch (error) {
    next(error)
  }
}

// Signing up is not enough: the email must be proven before anything can be seen or written.
export function requireVerified(request: Request, response: Response, next: NextFunction): void {
  if (!request.user?.emailVerifiedAt) {
    response.status(403).json({ success: false, message: 'Please verify your email first.' })
    return
  }
  next()
}
