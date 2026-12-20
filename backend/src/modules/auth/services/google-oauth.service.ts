import { randomBytes, randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { OAuth2Client } from 'google-auth-library'

import { db } from '../../../config/database.js'
import { users, authAccounts } from '../../../db/schema.js'
import { createSession } from './session.service.js'

const clientId = process.env.GOOGLE_CLIENT_ID
const clientSecret = process.env.GOOGLE_CLIENT_SECRET
const callbackUrl = process.env.GOOGLE_CALLBACK_URL

if (!clientId || !clientSecret || !callbackUrl) {
  throw new Error('Google OAuth environment variables are missing')
}

const googleClient = new OAuth2Client(
  clientId,
  clientSecret,
  callbackUrl,
)

export function getGoogleAuthorizationUrl(state: string): string {
  return googleClient.generateAuthUrl({
    access_type: 'online',
    scope: ['openid', 'email', 'profile'],
    state,
  })
}

type GoogleLoginResult =
  | { success: true; sessionToken: string }
  | { success: false; message: string }

function createUsernameBase(name: string, email: string): string {
  const source = name || email.split('@')[0] || 'hopomo'
  const base = source
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 15)

  return base.length >= 3 ? base : 'hopomo'
}

export async function loginWithGoogle(
  code: string,
): Promise<GoogleLoginResult> {
  const { tokens } = await googleClient.getToken(code)

  if (!tokens.id_token) {
    return {
      success: false,
      message: 'Google did not return an ID token',
    }
  }

  const ticket = await googleClient.verifyIdToken({
    idToken: tokens.id_token,
    audience: clientId,
  })

  const payload = ticket.getPayload()

  if (
    !payload?.sub ||
    !payload.email ||
    payload.email_verified !== true
  ) {
    return {
      success: false,
      message: 'Google account email is not verified',
    }
  }

  const providerAccountId = payload.sub
  const email = payload.email.toLowerCase()

  const [existingAccount] = await db
    .select({ userId: authAccounts.userId })
    .from(authAccounts)
    .where(
      and(
        eq(authAccounts.provider, 'google'),
        eq(authAccounts.providerAccountId, providerAccountId),
      ),
    )
    .limit(1)

  if (existingAccount) {
    return {
      success: true,
      sessionToken: await createSession(existingAccount.userId),
    }
  }

  const [emailOwner] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1)

  if (emailOwner) {
    return {
      success: false,
      message: 'An account with this email already exists. Sign in using that account first.',
    }
  }

  const userId = randomUUID()
  const now = new Date()
  const displayName = (payload.name || email.split('@')[0]).slice(0, 50)
  const base = createUsernameBase(displayName, email)

  let username: string | null = null

  for (let attempt = 0; attempt < 10; attempt++) {
    const suffix = randomBytes(3).toString('hex')
    const candidate = `${base}_${suffix}`.slice(0, 24)

    const [taken] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, candidate))
      .limit(1)

    if (!taken) {
      username = candidate
      break
    }
  }

  if (!username) {
    return {
      success: false,
      message: 'Unable to generate a username. Please try again.',
    }
  }

  await db.transaction(async (tx) => {
    await tx.insert(users).values({
      id: userId,
      username,
      displayName,
      email,
      avatarUrl: payload.picture || null,
      emailVerifiedAt: now,
      createdAt: now,
      updatedAt: now,
    })

    await tx.insert(authAccounts).values({
      id: randomUUID(),
      userId,
      provider: 'google',
      providerAccountId,
      passwordHash: null,
      createdAt: now,
    })
  })

  return {
    success: true,
    sessionToken: await createSession(userId),
  }
}
