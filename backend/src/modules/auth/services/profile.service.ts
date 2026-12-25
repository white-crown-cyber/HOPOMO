import { and, eq, ne } from 'drizzle-orm'

import { db } from '../../../config/database.js'
import { users } from '../../../db/schema.js'

type ProfileInput = {
  username: string
  displayName: string
  bio: string
}

type ProfileResult = { success: true } | { success: false; status: 400 | 409; message: string }

const taken = { success: false, status: 409, message: 'That Signature ID is taken.' } as const

export async function updateProfile(userId: string, input: ProfileInput): Promise<ProfileResult> {
  const username = input.username.trim().toLowerCase()
  const displayName = input.displayName.trim()
  const bio = input.bio.trim()

  if (!/^[a-z0-9_]{3,24}$/.test(username)) {
    return { success: false, status: 400, message: 'Signature ID: 3 to 24 letters, numbers or underscores.' }
  }
  if (displayName.length < 2 || displayName.length > 50) {
    return { success: false, status: 400, message: 'Signature Name must be 2 to 50 characters.' }
  }
  if (bio.length > 160) {
    return { success: false, status: 400, message: 'Bio can have up to 160 characters.' }
  }

  const [other] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.username, username), ne(users.id, userId)))
    .limit(1)

  if (other) return taken

  try {
    await db
      .update(users)
      .set({ username, displayName, bio: bio || null, updatedAt: new Date() })
      .where(eq(users.id, userId))
  } catch (error) {
    // Someone else took the name between the check and the save.
    if (String(error).includes('UNIQUE')) return taken
    throw error
  }

  return { success: true }
}
