// One-to-one messages. Everything here is limited to conversations the asking person is part of.
// Status: Relaying (not yet on the other person's app), Received, Seen.
import { randomBytes } from 'node:crypto'
import { and, asc, desc, eq, inArray, isNull, lt, lte, or, sql } from 'drizzle-orm'
import { checkUpload, deliveryUrls, isOwnedMediaUrl, voiceUrl } from '../../media/services/storage.service.js'
import { db } from '../../../config/database.js'
import { follows, messageRequests, messages, users } from '../../../db/schema.js'
import { canSeePost } from '../../posts/services/visibility.js'
import { hiddenFrom, isBlockedEitherWay } from '../../social/services/safety.service.js'
import { allows } from '../../social/services/preferences.service.js'
import { changed } from './live.js'
import { toPerson } from '../../social/services/social.service.js'

export const MAX_MESSAGE_LENGTH = 1000

type Row = typeof messages.$inferSelect

// Who is typing to whom, kept in memory only: it matters for a few seconds.
const typing = new Map<string, number>()
const TYPING_MS = 6000

export function setTyping(me: string, to: string) {
  if (typing.size > 5000) typing.clear()
  if (me === to) return
  typing.set(`${me}>${to}`, Date.now())
  changed(to)
}

function toMessage(me: string, row: Row) {
  const fromMe = row.senderId === me
  return {
    id: row.id,
    fromMe,
    text: row.text,
    postId: row.postId ?? undefined,
    mediaUrl: row.mediaUrl ?? undefined,
    mediaKind: row.mediaKind ?? undefined,
    createdAt: row.createdAt.getTime(),
    status: !fromMe ? undefined : row.seenAt ? 'Seen' as const : row.receivedAt ? 'Received' as const : 'Relaying' as const,
  }
}

export const MESSAGE_PAGE = 30

// The newest messages of every conversation (one more than a page, to know if there are older ones), oldest first.
function latestPerChat(me: string) {
  const ranked = db.select({
    id: messages.id,
    n: sql<number>`row_number() over (partition by case when ${messages.senderId} = ${me} then ${messages.recipientId} else ${messages.senderId} end order by ${messages.createdAt} desc, ${messages.id} desc)`.as('n'),
  }).from(messages).where(or(eq(messages.senderId, me), eq(messages.recipientId, me))).as('ranked')
  return db.select().from(messages)
    .where(inArray(messages.id, db.select({ id: ranked.id }).from(ranked).where(lte(ranked.n, MESSAGE_PAGE + 1))))
    .orderBy(asc(messages.createdAt), asc(messages.id))
}

// The page of messages before the oldest one the app holds.
export async function getOlder(me: string, other: string, before: unknown) {
  if (typeof before !== 'string' || (await isBlockedEitherWay(me, other))) return { messages: [], hasOlder: false }
  const between = or(and(eq(messages.senderId, me), eq(messages.recipientId, other)), and(eq(messages.senderId, other), eq(messages.recipientId, me)))
  const [first] = await db.select().from(messages).where(and(between, eq(messages.id, before))).limit(1)
  if (!first) return { messages: [], hasOlder: false }
  const rows = await db.select().from(messages)
    .where(and(between, or(lt(messages.createdAt, first.createdAt), and(eq(messages.createdAt, first.createdAt), lt(messages.id, first.id)))))
    .orderBy(desc(messages.createdAt), desc(messages.id)).limit(MESSAGE_PAGE + 1)
  return { messages: rows.slice(0, MESSAGE_PAGE).reverse().map((m) => toMessage(me, m)), hasOlder: rows.length > MESSAGE_PAGE }
}

export async function getChats(me: string) {
  // My app is asking, so everything sent to me has now arrived.
  const arrived = await db.update(messages).set({ receivedAt: new Date() }).where(and(eq(messages.recipientId, me), isNull(messages.receivedAt))).returning({ from: messages.senderId })
  for (const from of new Set(arrived.map((m) => m.from))) changed(from)

  const [rows, decisions, following, written] = await Promise.all([
    latestPerChat(me),
    db.select().from(messageRequests).where(eq(messageRequests.userId, me)),
    db.select({ id: follows.followeeId }).from(follows).where(eq(follows.followerId, me)),
    db.selectDistinct({ id: messages.recipientId }).from(messages).where(eq(messages.senderId, me)),
  ])
  const wroteTo = new Set(written.map((w) => w.id))

  const byPerson = new Map<string, Row[]>()
  for (const row of rows) {
    const other = row.senderId === me ? row.recipientId : row.senderId
    byPerson.set(other, [...(byPerson.get(other) ?? []), row])
  }

  const answered = new Map(decisions.map((d) => [d.otherId, d.accepted]))
  const followed = new Set(following.map((f) => f.id))

  const hidden = await hiddenFrom(me)
  const chats = [...byPerson].flatMap(([userId, list]) => {
    if (hidden.has(userId)) return []
    const iWrote = wroteTo.has(userId)
    if (!iWrote && answered.get(userId) === false) return []
    return [{
      id: userId,
      userId,
      // A stranger's first messages wait under Requests.
      request: !iWrote && !answered.get(userId) && !followed.has(userId),
      unread: list.some((m) => m.recipientId === me && !m.seenAt),
      messages: list.slice(-MESSAGE_PAGE).map((m) => toMessage(me, m)),
      hasOlder: list.length > MESSAGE_PAGE,
      typing: Date.now() - (typing.get(`${userId}>${me}`) ?? 0) < TYPING_MS,
    }]
  })

  const ids = chats.map((c) => c.userId)
  const people = ids.length ? await db.select().from(users).where(inArray(users.id, ids)) : []
  return { chats, people: people.map(toPerson) }
}

export async function sendMessage(me: string, to: string, rawText: unknown, rawPostId: unknown, rawMedia?: unknown, rawMediaKind?: unknown, rawKey?: unknown) {
  const text = typeof rawText === 'string' ? rawText.trim() : ''
  const postId = typeof rawPostId === 'string' && rawPostId ? rawPostId : null
  let mediaUrl: string | null = null
  const mediaKind: 'photo' | 'voice' | null = rawMediaKind === 'photo' || rawMediaKind === 'voice' ? rawMediaKind : null
  if (rawMedia !== undefined && rawMedia !== null) {
    // Only a file this account uploaded itself.
    if (typeof rawMedia !== 'string' || !mediaKind || !isOwnedMediaUrl(rawMedia, me, mediaKind)) return null
    if (!(await checkUpload(rawMedia, mediaKind)).ok) return null
    mediaUrl = mediaKind === 'voice' ? voiceUrl(rawMedia) : deliveryUrls(rawMedia, 'photo').mediaUrl
  }
  if (me === to || (!text && !postId && !mediaUrl) || text.length > MAX_MESSAGE_LENGTH) return null

  const [person] = await db.select({ id: users.id }).from(users).where(eq(users.id, to)).limit(1)
  if (!person || (await isBlockedEitherWay(me, to))) return null
  if (postId && !(await canSeePost(me, postId))) return null
  // Someone who only takes messages from Bonded people can still be answered once they have written to me.
  const [theirs] = await db.select({ id: messages.id }).from(messages).where(and(eq(messages.senderId, to), eq(messages.recipientId, me))).limit(1)
  if (!theirs && !(await allows(to, me, 'messageFrom'))) return null

  // The app gives each message its own key, so sending it again after a lost connection does not double it.
  const key = typeof rawKey === 'string' && /^[0-9a-f]{32}$/.test(rawKey) ? rawKey : undefined
  if (key) {
    const [sent] = await db.select().from(messages).where(eq(messages.id, key)).limit(1)
    if (sent) return sent.senderId === me && sent.recipientId === to ? toMessage(me, sent) : null
  }
  const row = { id: key ?? randomBytes(16).toString('hex'), senderId: me, recipientId: to, text, postId, mediaUrl, mediaKind: mediaUrl ? mediaKind : null, createdAt: new Date(), receivedAt: null, seenAt: null }
  await db.insert(messages).values(row)
  typing.delete(`${me}>${to}`)
  changed(to)
  changed(me) // my other devices
  return toMessage(me, row)
}

export async function markSeen(me: string, other: string) {
  const now = new Date()
  await db.update(messages).set({ seenAt: now, receivedAt: now })
    .where(and(eq(messages.recipientId, me), eq(messages.senderId, other), isNull(messages.seenAt)))
  changed(other)
}

export async function answerRequest(me: string, other: string, accepted: boolean) {
  const [person] = await db.select({ id: users.id }).from(users).where(eq(users.id, other)).limit(1)
  if (!person || me === other) return false
  await db.insert(messageRequests).values({ userId: me, otherId: other, accepted })
    .onConflictDoUpdate({ target: [messageRequests.userId, messageRequests.otherId], set: { accepted } })
  return true
}
