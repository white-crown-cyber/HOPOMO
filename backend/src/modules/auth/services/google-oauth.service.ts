import { randomBytes, randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { OAuth2Client } from 'google-auth-library'

import { db } from '../../../config/database.js'
import { users, authAccounts } from '../../../db/schema.js'
import { createSession } from './session.service.js'

type GoogleConfig = {
  clientId: string
  clientSecret: string
  callbackUrl: string
}

function readGoogleConfig(): GoogleConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  const callbackUrl = process.env.GOOGLE_CALLBACK_URL

  if (!clientId || !clientSecret || !callbackUrl) return null

  return { clientId, clientSecret, callbackUrl }
}

// Google settings are read only when someone actually uses Google sign-in,
// so a missing setting no longer stops the whole server from starting.
function createGoogleClient() {
  const config = readGoogleConfig()

  if (!config) {
    throw new Error('Google OAuth environment variables are missing')
  }

  return {
    clientId: config.clientId,
    client: new OAuth2Client(
      config.clientId,
      config.clientSecret,
      config.callbackUrl,
    ),
  }
}

export function isGoogleConfigured(): boolean {
  return readGoogleConfig() !== null
}

export function getGoogleAuthorizationUrl(state: string): string {
  return createGoogleClient().client.generateAuthUrl({
    access_type: 'online',
    scope: ['openid', 'email', 'profile'],
    prompt: 'select_account',
    state,
  })
}

export type GoogleLoginFailureReason =
  | 'no_id_token'
  | 'email_not_verified'
  | 'email_exists'
  | 'username_unavailable'
  | 'suspended'

export type GoogleLoginResult =
  | { success: true; sessionToken: string }
  | {
      success: false
      reason: GoogleLoginFailureReason
      message: string
    }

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
  const { client, clientId } = createGoogleClient()

  const { tokens } = await client.getToken(code)

  if (!tokens.id_token) {
    return {
      success: false,
      reason: 'no_id_token',
      message: 'Google did not return an ID token',
    }
  }

  const ticket = await client.verifyIdToken({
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
      reason: 'email_not_verified',
      message: 'Google account email is not verified',
    }
  }

  const providerAccountId = payload.sub
  const email = payload.email.trim().toLowerCase()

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
    const [owner] = await db.select({ suspendedAt: users.suspendedAt }).from(users).where(eq(users.id, existingAccount.userId)).limit(1)
    if (owner?.suspendedAt) {
      return { success: false, reason: 'suspended', message: 'This account is suspended.' }
    }

    return {
      success: true,
      sessionToken: await createSession(existingAccount.userId),
    }
  }

  // Never merge accounts only because the emails match.
  // Linking Google to an existing account needs a separate,
  // deliberate step while the person is signed in to that account.
  const [emailOwner] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1)

  if (emailOwner) {
    return {
      success: false,
      reason: 'email_exists',
      message:
        'An account with this email already exists. Sign in using that account first.',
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
      reason: 'username_unavailable',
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