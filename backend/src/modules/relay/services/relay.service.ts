// One-to-one and Crew messages. Everything here is limited to conversations the asking person is part of.
// Status: Relaying (not yet on the other person's app), Received, Seen.
import { randomBytes } from 'node:crypto'
import { and, asc, desc, eq, gt, inArray, isNull, lt, lte, ne, or, sql } from 'drizzle-orm'
import { checkUpload, deliveryUrls, isOwnedMediaUrl, voiceUrl, type UploadKind } from '../../media/services/storage.service.js'
import { db } from '../../../config/database.js'
import { chatPrefs, chatTimers, crewMembers, crews, follows, messagePins, messageRequests, messages, users } from '../../../db/schema.js'
import { canSeePost } from '../../posts/services/visibility.js'
import { hiddenFrom } from '../../social/services/safety.service.js'
import { allows } from '../../social/services/preferences.service.js'
import { toPerson } from '../../social/services/social.service.js'
import { eraseMessages, everyoneIn, inChat, isCrewId, openChat, timerOf, visible, type Chat, type MemberRow, type MessageRow } from './chat.js'
import { messageSent } from '../../push/events.js'
import { changed } from './live.js'
import { present, type Status } from './view.js'

export const MAX_MESSAGE_LENGTH = 1000
export const MESSAGE_PAGE = 30
export const MAX_POLL_CHOICES = 10

// Who is typing where, kept in memory only: it matters for a few seconds.
const typing = new Map<string, number>()
const TYPING_MS = 6000

export async function setTyping(me: string, chatId: string) {
  const chat = await openChat(me, chatId)
  if (!chat) return
  if (typing.size > 5000) typing.clear()
  typing.set(`${me}>${chatId}`, Date.now())
  for (const id of await everyoneIn(me, chat)) if (id !== me) changed(id)
}

const isTyping = (key: string) => Date.now() - (typing.get(key) ?? 0) < TYPING_MS

const directStatus = (row: MessageRow): Status => (row.seenAt ? 'Seen' : row.receivedAt ? 'Received' : 'Relaying')

// In a Crew a message is Received or Seen once everyone who was there has it.
export function crewStatus(me: string, members: MemberRow[]) {
  return (row: MessageRow): Status => {
    const others = members.filter((m) => m.userId !== me && m.joinedAt <= row.createdAt)
    // Nobody else was there to get it (they have since left, or joined later).
    if (!others.length) return 'Received'
    if (others.every((m) => m.readAt && m.readAt >= row.createdAt)) return 'Seen'
    if (others.every((m) => m.receivedAt && m.receivedAt >= row.createdAt)) return 'Received'
    return 'Relaying'
  }
}

// The newest messages of every one-to-one conversation (one more than a page, to know if there are older ones), oldest first.
function latestPerChat(me: string) {
  const ranked = db.select({
    id: messages.id,
    n: sql<number>`row_number() over (partition by case when ${messages.senderId} = ${me} then ${messages.recipientId} else ${messages.senderId} end order by ${messages.createdAt} desc, ${messages.id} desc)`.as('n'),
  }).from(messages).where(and(isNull(messages.crewId), or(eq(messages.senderId, me), eq(messages.recipientId, me)), visible(me))).as('ranked')
  return db.select().from(messages)
    .where(inArray(messages.id, db.select({ id: ranked.id }).from(ranked).where(lte(ranked.n, MESSAGE_PAGE + 1))))
    .orderBy(asc(messages.createdAt), asc(messages.id))
}

async function pinsOf(me: string, chat: Chat, hidden: Set<string>) {
  const pins = await db.select({ row: messages }).from(messagePins).innerJoin(messages, eq(messages.id, messagePins.messageId))
    .where(and(eq(messagePins.chatKey, chat.key), inChat(me, chat), visible(me), isNull(messages.deletedAt))).orderBy(desc(messagePins.pinnedAt))
  return (await present(me, pins.map((p) => p.row).filter((r) => !hidden.has(r.senderId)), directStatus)).map((m) => ({ id: m.id, text: m.preview }))
}

// The page of messages before the oldest one the app holds.
export async function getOlder(me: string, chatId: string, before: unknown) {
  const none = { messages: [], hasOlder: false }
  const chat = typeof before === 'string' ? await openChat(me, chatId) : null
  if (!chat) return none
  const [first] = await db.select().from(messages).where(and(inChat(me, chat), eq(messages.id, before as string))).limit(1)
  if (!first) return none
  const rows = await db.select().from(messages)
    .where(and(inChat(me, chat), visible(me), or(lt(messages.createdAt, first.createdAt), and(eq(messages.createdAt, first.createdAt), lt(messages.id, first.id)))))
    .orderBy(desc(messages.createdAt), desc(messages.id)).limit(MESSAGE_PAGE + 1)
  const hidden = await hiddenFrom(me)
  const members = chat.crew ? await db.select().from(crewMembers).where(eq(crewMembers.crewId, chat.crew.id)) : []
  const page = rows.slice(0, MESSAGE_PAGE).reverse().filter((r) => !chat.crew || !hidden.has(r.senderId))
  return { messages: await present(me, page, chat.crew ? crewStatus(me, members) : directStatus, hidden), hasOlder: rows.length > MESSAGE_PAGE }
}

async function directChats(me: string, hidden: Set<string>) {
  // My app is asking, so everything sent to me has now arrived.
  const arrived = await db.update(messages).set({ receivedAt: new Date() }).where(and(isNull(messages.crewId), eq(messages.recipientId, me), isNull(messages.receivedAt))).returning({ from: messages.senderId })
  for (const from of new Set(arrived.map((m) => m.from))) changed(from)

  const [rows, decisions, following, written] = await Promise.all([
    latestPerChat(me),
    db.select().from(messageRequests).where(eq(messageRequests.userId, me)),
    db.select({ id: follows.followeeId }).from(follows).where(eq(follows.followerId, me)),
    db.selectDistinct({ id: messages.recipientId }).from(messages).where(and(isNull(messages.crewId), eq(messages.senderId, me))),
  ])
  const wroteTo = new Set(written.map((w) => w.id))
  const byPerson = new Map<string, MessageRow[]>()
  for (const row of rows) {
    const other = row.senderId === me ? row.recipientId : row.senderId
    byPerson.set(other, [...(byPerson.get(other) ?? []), row])
  }
  const answered = new Map(decisions.map((d) => [d.otherId, d.accepted]))
  const followed = new Set(following.map((f) => f.id))

  const chats = await Promise.all([...byPerson].map(async ([userId, list]) => {
    if (hidden.has(userId)) return null
    const iWrote = wroteTo.has(userId)
    if (!iWrote && answered.get(userId) === false) return null
    const chat: Chat = { other: userId, key: `u:${[me, userId].sort().join(':')}` }
    const unreadCount = list.filter((m) => m.recipientId === me && !m.seenAt).length
    return {
      id: userId,
      userId,
      // A stranger's first messages wait under Requests.
      request: !iWrote && !answered.get(userId) && !followed.has(userId),
      unread: unreadCount > 0,
      unreadCount,
      messages: await present(me, list.slice(-MESSAGE_PAGE), directStatus, hidden),
      hasOlder: list.length > MESSAGE_PAGE,
      typing: isTyping(`${userId}>${me}`),
      pins: await pinsOf(me, chat, hidden),
      timer: await timerOf(chat.key),
    }
  }))
  return chats.filter((c) => c !== null)
}

async function crewChats(me: string, hidden: Set<string>) {
  const mine = await db.select({ crew: crews, member: crewMembers }).from(crewMembers)
    .innerJoin(crews, eq(crews.id, crewMembers.crewId)).where(eq(crewMembers.userId, me))
  if (!mine.length) return []
  const [me_] = await db.select({ username: users.username }).from(users).where(eq(users.id, me)).limit(1)
  const everyone = await db.select().from(crewMembers).where(inArray(crewMembers.crewId, mine.map((m) => m.crew.id)))
  const timers = await db.select().from(chatTimers).where(inArray(chatTimers.chatKey, mine.map((m) => `c:${m.crew.id}`)))

  return Promise.all(mine.map(async ({ crew, member }) => {
    const chat: Chat = { crew, member, key: `c:${crew.id}` }
    const rows = await db.select().from(messages).where(and(inChat(me, chat), visible(me))).orderBy(desc(messages.createdAt), desc(messages.id)).limit(MESSAGE_PAGE + 1)
    const members = everyone.filter((m) => m.crewId === crew.id)
    // Something new has reached my app: tell the senders.
    if (rows[0] && (!member.receivedAt || member.receivedAt < rows[0].createdAt)) {
      await db.update(crewMembers).set({ receivedAt: new Date() }).where(and(eq(crewMembers.crewId, crew.id), eq(crewMembers.userId, me)))
      for (const id of new Set(rows.map((r) => r.senderId))) if (id !== me) changed(id)
    }
    const shown = rows.slice(0, MESSAGE_PAGE).reverse().filter((r) => !hidden.has(r.senderId))
    const unread = await db.select({ text: messages.text }).from(messages)
      .where(and(inChat(me, chat), visible(me), ne(messages.senderId, me), gt(messages.createdAt, member.readAt ?? member.joinedAt), isNull(messages.deletedAt), sql`coalesce(${messages.mediaKind}, '') <> 'event'`)).limit(100)
    const handle = `@${me_?.username.toLowerCase()}`
    return {
      id: crew.id,
      userId: crew.id,
      request: false,
      unread: unread.length > 0,
      unreadCount: unread.length,
      mentioned: unread.some((m) => m.text.toLowerCase().split(/[^\w@.]+/).includes(handle)) || undefined,
      messages: await present(me, shown, crewStatus(me, members), hidden),
      hasOlder: rows.length > MESSAGE_PAGE,
      typing: members.some((m) => m.userId !== me && !hidden.has(m.userId) && isTyping(`${m.userId}>${crew.id}`)),
      typingIds: members.filter((m) => m.userId !== me && !hidden.has(m.userId) && isTyping(`${m.userId}>${crew.id}`)).map((m) => m.userId),
      pins: await pinsOf(me, chat, hidden),
      timer: timers.find((t) => t.chatKey === chat.key)?.seconds ?? 0,
      crew: {
        name: crew.name,
        photo: crew.photoUrl ?? undefined,
        role: member.role,
        muted: member.muted,
        members: members.length,
        canSend: crew.whoSends === 'all' || member.role !== 'member',
        createdAt: crew.createdAt.getTime(),
      },
    }
  }))
}

export async function getChats(me: string) {
  const hidden = await hiddenFrom(me)
  const [direct, group] = [await directChats(me, hidden), await crewChats(me, hidden)]
  const ids = [...new Set([...direct.map((c) => c.userId), ...group.flatMap((c) => c.messages.map((m) => m.senderId))])].filter((id) => id !== me)
  const people = ids.length ? await db.select().from(users).where(inArray(users.id, ids)) : []
  const prefs = new Map((await db.select().from(chatPrefs).where(eq(chatPrefs.userId, me))).map((p) => [p.chatId, p]))
  const chats = [...direct, ...group].map((c) => {
    const p = prefs.get(c.userId)
    return { ...c, pinned: p?.pinned || undefined, archived: p?.archived || undefined, muted: p?.muted || undefined }
  })
  return { chats, people: people.map(toPerson) }
}

export interface Extras { replyTo?: unknown; fileName?: unknown; poll?: unknown }

function readPoll(raw: unknown) {
  const poll = raw as { choices?: unknown; many?: unknown } | undefined
  if (!Array.isArray(poll?.choices)) return null
  const choices = poll.choices.map((c) => (typeof c === 'string' ? c.trim().slice(0, 100) : '')).filter(Boolean)
  if (choices.length < 2 || choices.length > MAX_POLL_CHOICES) return null
  return JSON.stringify({ choices, many: poll.many === true })
}

const UPLOADS = ['photo', 'voice', 'video', 'file'] as const

export async function sendMessage(me: string, chatId: string, rawText: unknown, rawPostId: unknown, rawMedia?: unknown, rawMediaKind?: unknown, rawKey?: unknown, extras: Extras = {}) {
  const text = typeof rawText === 'string' ? rawText.trim() : ''
  const postId = typeof rawPostId === 'string' && rawPostId ? rawPostId : null
  const chat = await openChat(me, chatId)
  if (!chat || text.length > MAX_MESSAGE_LENGTH) return null
  if (chat.crew && chat.crew.whoSends === 'admins' && chat.member.role === 'member') return null

  let mediaUrl: string | null = null
  let mediaKind: MessageRow['mediaKind'] = null
  let poll: string | null = null
  if (rawMedia !== undefined && rawMedia !== null) {
    const kind = UPLOADS.find((k) => k === rawMediaKind) as UploadKind | undefined
    // Only a file this account uploaded itself.
    if (typeof rawMedia !== 'string' || !kind || !isOwnedMediaUrl(rawMedia, me, kind)) return null
    if (!(await checkUpload(rawMedia, kind)).ok) return null
    mediaKind = kind
    mediaUrl = kind === 'voice' ? voiceUrl(rawMedia) : kind === 'file' ? rawMedia : deliveryUrls(rawMedia, kind).mediaUrl
  } else if (extras.poll !== undefined) {
    poll = readPoll(extras.poll)
    if (!poll || !text) return null
    mediaKind = 'poll'
  }
  if (!text && !postId && !mediaUrl) return null
  if (postId && !(await canSeePost(me, postId))) return null
  if (chat.other) {
    // Someone who only takes messages from Bonded people can still be answered once they have written to me.
    const [theirs] = await db.select({ id: messages.id }).from(messages).where(and(isNull(messages.crewId), eq(messages.senderId, chat.other), eq(messages.recipientId, me))).limit(1)
    if (!theirs && !(await allows(chat.other, me, 'messageFrom'))) return null
  }
  let replyTo: string | null = null
  if (typeof extras.replyTo === 'string') {
    const [found] = await db.select({ id: messages.id }).from(messages).where(and(inChat(me, chat), visible(me), eq(messages.id, extras.replyTo))).limit(1)
    replyTo = found?.id ?? null
  }

  // The app gives each message its own key, so sending it again after a lost connection does not double it.
  const key = typeof rawKey === 'string' && /^[0-9a-f]{32}$/.test(rawKey) ? rawKey : undefined
  if (key) {
    const [sent] = await db.select().from(messages).where(eq(messages.id, key)).limit(1)
    if (sent) {
      if (sent.senderId !== me || (chat.crew ? sent.crewId !== chat.crew.id : sent.recipientId !== chat.other)) return null
      return (await present(me, [sent], directStatus))[0]
    }
  }
  const now = new Date()
  const timer = await timerOf(chat.key)
  const row: MessageRow = {
    id: key ?? randomBytes(16).toString('hex'), senderId: me, recipientId: chat.other ?? me, crewId: chat.crew?.id ?? null,
    text, postId, mediaUrl, mediaKind, poll, replyTo,
    fileName: mediaKind === 'file' && typeof extras.fileName === 'string' ? extras.fileName.trim().slice(0, 120) || 'File' : null,
    forwarded: null, createdAt: now, receivedAt: null, seenAt: null, editedAt: null, deletedAt: null,
    expiresAt: timer ? new Date(now.getTime() + timer * 1000) : null,
  }
  await db.insert(messages).values(row)
  typing.delete(`${me}>${chatId}`)
  for (const id of await everyoneIn(me, chat)) changed(id) // includes my other devices
  messageSent(me, chat, row)
  return (await present(me, [row], () => 'Relaying'))[0]
}

export async function markSeen(me: string, chatId: string) {
  const chat = await openChat(me, chatId)
  if (!chat) return
  const now = new Date()
  if (chat.crew) {
    await db.update(crewMembers).set({ readAt: now, receivedAt: now }).where(and(eq(crewMembers.crewId, chat.crew.id), eq(crewMembers.userId, me)))
    for (const id of await everyoneIn(me, chat)) if (id !== me) changed(id)
    return
  }
  await db.update(messages).set({ seenAt: now, receivedAt: now })
    .where(and(isNull(messages.crewId), eq(messages.recipientId, me), eq(messages.senderId, chat.other), isNull(messages.seenAt)))
  changed(chat.other)
}

export async function answerRequest(me: string, other: string, accepted: boolean) {
  const [person] = await db.select({ id: users.id }).from(users).where(eq(users.id, other)).limit(1)
  if (!person || me === other || isCrewId(other)) return false
  await db.insert(messageRequests).values({ userId: me, otherId: other, accepted })
    .onConflictDoUpdate({ target: [messageRequests.userId, messageRequests.otherId], set: { accepted } })
  return true
}

export async function clearExpiredMessages() {
  const rows = await db.select({ id: messages.id }).from(messages).where(lt(messages.expiresAt, new Date())).limit(2000)
  await eraseMessages(rows.map((r) => r.id))
}
