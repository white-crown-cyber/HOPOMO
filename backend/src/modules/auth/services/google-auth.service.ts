import { randomBytes, randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { OAuth2Client } from 'google-auth-library'

import { db } from '../../../config/database.js'
import { users, authAccounts } from '../../../db/schema.js'
import { createSession } from './session.service.js'

function getGoogleClient() {
  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  const callbackUrl = process.env.GOOGLE_CALLBACK_URL

  if (!clientId || !clientSecret || !callbackUrl) {
    throw new Error('Google OAuth environment variables are missing')
  }

  return new OAuth2Client(clientId, clientSecret, callbackUrl)
}

export function getGoogleAuthUrl(state: string): string {
  return getGoogleClient().generateAuthUrl({
    scope: ['openid', 'email', 'profile'],
    state,
    prompt: 'select_account',
  })
}

export async function completeGoogleSignIn(code: string) {
  const client = getGoogleClient()
  const clientId = process.env.GOOGLE_CLIENT_ID!

  const { tokens } = await client.getToken(code)

  if (!tokens.id_token) {
    throw new Error('Google did not return an ID token')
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
    throw new Error('Google account email is not verified')
  }

  const email = payload.email.trim().toLowerCase()
  const googleId = payload.sub
  const displayName = (payload.name || email.split('@')[0]).trim()
  const avatarUrl = payload.picture || null

  const [existingGoogleAccount] = await db
    .select({ userId: authAccounts.userId })
    .from(authAccounts)
    .where(
      and(
        eq(authAccounts.provider, 'google'),
        eq(authAccounts.providerAccountId, googleId),
      ),
    )
    .limit(1)

  let userId: string

  if (existingGoogleAccount) {
    userId = existingGoogleAccount.userId
  } else {
    const [existingEmailUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1)

    if (existingEmailUser) {
      throw new Error('EMAIL_ALREADY_REGISTERED')
    }

    const baseUsername =
      displayName
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 15) || 'hopomo_user'

    let username = ''

    for (let attempt = 0; attempt < 10; attempt++) {
      const suffix = randomBytes(3).toString('hex')
      username = `${baseUsername}_${suffix}`.slice(0, 24)

      const [existingUsername] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.username, username))
        .limit(1)

      if (!existingUsername) break
      username = ''
    }

    if (!username) {
      throw new Error('Unable to generate a unique username')
    }

    userId = randomUUID()
    const now = new Date()

    await db.transaction(async (tx) => {
      await tx.insert(users).values({
        id: userId,
        username,
        displayName: displayName.slice(0, 50),
        email,
        avatarUrl,
        emailVerifiedAt: now,
        createdAt: now,
        updatedAt: now,
      })

      await tx.insert(authAccounts).values({
        id: randomUUID(),
        userId,
        provider: 'google',
        providerAccountId: googleId,
        passwordHash: null,
        createdAt: now,
      })
    })
  }

  const sessionToken = await createSession(userId)

  return { userId, sessionToken }
}
