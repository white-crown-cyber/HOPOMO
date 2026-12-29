// Stories: a photo or short video that disappears after 24 hours.
// Followers see them (or only Bonded people, if the author chose that).
import { randomBytes } from 'node:crypto'
import { and, asc, eq, gt, inArray, lte } from 'drizzle-orm'
import { db } from '../../../config/database.js'
import { follows, stories, storyViews, users } from '../../../db/schema.js'
import { checkUpload, deleteMediaFile, deliveryUrls, isOwnedMediaUrl } from '../../media/services/storage.service.js'
import { hiddenFrom } from '../../social/services/safety.service.js'
import { toPerson } from '../../social/services/social.service.js'

export const STORY_MS = 24 * 60 * 60 * 1000
export const MAX_STORIES = 30

// Old stories are cleared away whenever someone looks.
export async function clearExpired(now = Date.now()) {
  const old = await db.select().from(stories).where(lte(stories.createdAt, new Date(now - STORY_MS))).limit(50)
  if (!old.length) return
  const ids = old.map((s) => s.id)
  await db.delete(storyViews).where(inArray(storyViews.storyId, ids))
  await db.delete(stories).where(inArray(stories.id, ids))
  for (const story of old) void deleteMediaFile(story.mediaUrl)
}

// The people whose stories I may see, and which of them follow me back.
async function circle(me: string) {
  const [mine, theirs, hidden] = await Promise.all([
    db.select({ id: follows.followeeId }).from(follows).where(eq(follows.followerId, me)),
    db.select({ id: follows.followerId }).from(follows).where(eq(follows.followeeId, me)),
    hiddenFrom(me),
  ])
  const back = new Set(theirs.map((r) => r.id))
  return { authors: [me, ...mine.map((r) => r.id).filter((id) => !hidden.has(id))], back }
}

async function visibleStories(me: string, now: number) {
  const { authors, back } = await circle(me)
  const rows = await db.select().from(stories)
    .where(and(inArray(stories.authorId, authors), gt(stories.createdAt, new Date(now - STORY_MS))))
    .orderBy(asc(stories.createdAt))
  return rows.filter((s) => s.authorId === me || s.audience === 'followers' || back.has(s.authorId))
}

export async function listStories(me: string, now = Date.now()) {
  await clearExpired(now)
  const rows = await visibleStories(me, now)
  const ids = rows.map((s) => s.id)
  const views = ids.length ? await db.select().from(storyViews).where(inArray(storyViews.storyId, ids)) : []
  const authorIds = [...new Set(rows.map((s) => s.authorId))]
  const people = authorIds.length ? await db.select().from(users).where(inArray(users.id, authorIds)) : []
  const viewerIds = [...new Set(views.filter((v) => rows.some((s) => s.id === v.storyId && s.authorId === me)).map((v) => v.userId))]
  const viewers = viewerIds.length ? await db.select().from(users).where(inArray(users.id, viewerIds)) : []

  const groups = people.map((person) => {
    const items = rows.filter((s) => s.authorId === person.id).map((s) => ({
      id: s.id,
      kind: s.kind,
      mediaUrl: s.mediaUrl,
      posterUrl: s.posterUrl ?? undefined,
      audience: s.audience,
      createdAt: s.createdAt.getTime(),
      seen: s.authorId === me || views.some((v) => v.storyId === s.id && v.userId === me),
      // Only the author learns who watched.
      viewers: s.authorId === me ? viewers.filter((u) => views.some((v) => v.storyId === s.id && v.userId === u.id)).map(toPerson) : undefined,
    }))
    return { person: toPerson(person), items }
  })
  // Mine first, then unseen ones, newest first.
  const rank = (g: (typeof groups)[number]) => (g.person.id === me ? 2 : g.items.some((i) => !i.seen) ? 1 : 0)
  return groups.sort((a, b) => rank(b) - rank(a) || b.items[b.items.length - 1].createdAt - a.items[a.items.length - 1].createdAt)
}

export async function addStory(me: string, kind: unknown, url: unknown, audience: unknown): Promise<boolean | string> {
  if ((kind !== 'photo' && kind !== 'video') || typeof url !== 'string' || !isOwnedMediaUrl(url, me, kind)) return false
  if (audience !== 'followers' && audience !== 'bonded') return false
  const mine = await db.select({ id: stories.id }).from(stories).where(and(eq(stories.authorId, me), gt(stories.createdAt, new Date(Date.now() - STORY_MS))))
  if (mine.length >= MAX_STORIES) return false
  const check = await checkUpload(url, kind)
  if (!check.ok) return check.message
  await db.insert(stories).values({ id: randomBytes(16).toString('hex'), authorId: me, kind, audience, createdAt: new Date(), ...deliveryUrls(url, kind) })
  return true
}

// A story I may see right now.
export const seenStory = async (me: string, storyId: string) => (await visibleStories(me, Date.now())).find((s) => s.id === storyId)

export async function viewStory(me: string, storyId: string): Promise<boolean> {
  const story = await seenStory(me, storyId)
  if (!story) return false
  if (story.authorId !== me) await db.insert(storyViews).values({ storyId, userId: me, createdAt: new Date() }).onConflictDoNothing()
  return true
}

export async function deleteStory(me: string, storyId: string): Promise<boolean> {
  const [story] = await db.select().from(stories).where(and(eq(stories.id, storyId), eq(stories.authorId, me))).limit(1)
  if (!story) return false
  await db.delete(storyViews).where(eq(storyViews.storyId, storyId))
  await db.delete(stories).where(eq(stories.id, storyId))
  void deleteMediaFile(story.mediaUrl)
  return true
}
