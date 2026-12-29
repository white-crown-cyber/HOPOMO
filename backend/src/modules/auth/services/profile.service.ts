import { and, eq, ne } from 'drizzle-orm'

import { db } from '../../../config/database.js'
import { users } from '../../../db/schema.js'
import { isPictureAddress, pictureUrl } from '../../../shared/pictures.js'

type ProfileInput = {
  username: string
  displayName: string
  bio: string
  // Left out = unchanged, null = removed.
  avatarUrl?: string | null
  bannerUrl?: string | null
  location?: string | null
}

type ProfileResult = { success: true } | { success: false; status: 400 | 409; message: string }

// Pictures are small JPEGs made by the app. An https address is a Google account picture.
function isPicture(value: string | null | undefined, maxLength: number): boolean {
  if (value === undefined || value === null) return true
  return value.length <= maxLength && /^(data:image\/jpeg;base64,[A-Za-z0-9+/=]+|https:\/\/\S+)$/.test(value)
}

export async function getProfileExtras(userId: string) {
  const [row] = await db
    .select({ bannerUrl: users.bannerUrl, location: users.location, updatedAt: users.updatedAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)

  return { bannerUrl: pictureUrl(userId, row?.bannerUrl ?? null, row?.updatedAt, 'banner'), location: row?.location ?? null }
}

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

  // The app sends the short address back when a picture was not changed.
  if (isPictureAddress(input.avatarUrl)) input = { ...input, avatarUrl: undefined }
  if (isPictureAddress(input.bannerUrl)) input = { ...input, bannerUrl: undefined }

  if (!isPicture(input.avatarUrl, 150_000) || !isPicture(input.bannerUrl, 700_000)) {
    return { success: false, status: 400, message: 'That picture is too large or not supported.' }
  }
  const location = input.location?.trim()
  if (location && location.length > 60) {
    return { success: false, status: 400, message: 'Location can have up to 60 characters.' }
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
      .set({
        username,
        displayName,
        bio: bio || null,
        ...(input.avatarUrl !== undefined && { avatarUrl: input.avatarUrl }),
        ...(input.bannerUrl !== undefined && { bannerUrl: input.bannerUrl }),
        ...(input.location !== undefined && { location: location || null }),
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
  } catch (error) {
    // Someone else took the name between the check and the save.
    if (String(error).includes('UNIQUE')) return taken
    throw error
  }

  return { success: true }
}
