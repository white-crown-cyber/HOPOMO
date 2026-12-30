// What can be done with a message once it is there.
import { randomBytes } from 'node:crypto'
import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import { db } from '../../../config/database.js'
import { chatPrefs, chatTimers, messageHidden, messagePins, messageReactions, messageStars, messages, pollVotes } from '../../../db/schema.js'
import { hiddenFrom } from '../../social/services/safety.service.js'
import { everyoneIn, findMessage, inChat, openChat, tell, timerOf, visible, type Chat, type MessageRow } from './chat.js'
import { messageSent } from '../../push/events.js'
import { MAX_MESSAGE_LENGTH } from './relay.service.js'
import { changed } from './live.js'
import { present } from './view.js'

export const EDIT_MINUTES = 15
export const MAX_PINS = 3
export const MAX_FORWARD = 5
export const TIMERS = [0, 24 * 3600, 7 * 24 * 3600, 90 * 24 * 3600]

// One emoji, not a word.
const isEmoji = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 16 && /\p{Extended_Pictographic}/u.test(value) && !/[\p{L}\p{N}\s]/u.test(value)

export async function react(me: string, id: unknown, emoji: unknown) {
  const found = await findMessage(me, id)
  if (!found || found.row.deletedAt || found.row.mediaKind === 'event') return false
  const mine = and(eq(messageReactions.messageId, found.row.id), eq(messageReactions.userId, me))
  if (!emoji) await db.delete(messageReactions).where(mine)
  else if (!isEmoji(emoji)) return false
  else {
    await db.insert(messageReactions).values({ messageId: found.row.id, userId: me, emoji })
      .onConflictDoUpdate({ target: [messageReactions.messageId, messageReactions.userId], set: { emoji } })
  }
  await tell(me, found.chat)
  return true
}

export async function edit(me: string, id: unknown, raw: unknown) {
  const text = typeof raw === 'string' ? raw.trim() : ''
  const found = await findMessage(me, id)
  if (!found || !text || text.length > MAX_MESSAGE_LENGTH) return false
  const { row } = found
  if (row.senderId !== me || row.deletedAt || row.mediaKind || row.postId || row.forwarded) return false
  if (Date.now() - row.createdAt.getTime() > EDIT_MINUTES * 60_000) return false
  await db.update(messages).set({ text, editedAt: new Date() }).where(eq(messages.id, row.id))
  await tell(me, found.chat)
  return true
}

export async function remove(me: string, id: unknown, forEveryone: boolean) {
  const found = await findMessage(me, id)
  if (!found) return false
  const { row, chat } = found
  if (!forEveryone) {
    await db.insert(messageHidden).values({ userId: me, messageId: row.id }).onConflictDoNothing()
    changed(me)
    return true
  }
  // My own, or any message of a Crew I look after.
  if (row.mediaKind === 'event' || (row.senderId !== me && !(chat.crew && chat.member.role !== 'member'))) return false
  await db.batch([
    db.update(messages).set({ deletedAt: new Date(), text: '', mediaUrl: null, mediaKind: null, postId: null, fileName: null, poll: null, replyTo: null }).where(eq(messages.id, row.id)),
    db.delete(messageReactions).where(eq(messageReactions.messageId, row.id)),
    db.delete(messagePins).where(eq(messagePins.messageId, row.id)),
    db.delete(pollVotes).where(eq(pollVotes.messageId, row.id)),
  ])
  await tell(me, chat)
  return true
}

export async function star(me: string, id: unknown, on: boolean) {
  const found = await findMessage(me, id)
  if (!found || found.row.deletedAt) return false
  if (on) await db.insert(messageStars).values({ userId: me, messageId: found.row.id, createdAt: new Date() }).onConflictDoNothing()
  else await db.delete(messageStars).where(and(eq(messageStars.userId, me), eq(messageStars.messageId, found.row.id)))
  changed(me)
  return true
}

export async function pin(me: string, id: unknown, on: boolean) {
  const found = await findMessage(me, id)
  if (!found || found.row.deletedAt || found.row.mediaKind === 'event') return false
  const { row, chat } = found
  if (chat.crew && chat.crew.whoEdits === 'admins' && chat.member.role === 'member') return false
  if (on) {
    await db.insert(messagePins).values({ chatKey: chat.key, messageId: row.id, pinnedAt: new Date() }).onConflictDoNothing()
    // Only the newest few stay.
    const all = await db.select().from(messagePins).where(eq(messagePins.chatKey, chat.key)).orderBy(desc(messagePins.pinnedAt))
    for (const old of all.slice(MAX_PINS)) await db.delete(messagePins).where(and(eq(messagePins.chatKey, chat.key), eq(messagePins.messageId, old.messageId)))
  } else await db.delete(messagePins).where(and(eq(messagePins.chatKey, chat.key), eq(messagePins.messageId, row.id)))
  await tell(me, chat)
  return true
}

export async function vote(me: string, id: unknown, choice: unknown) {
  const found = await findMessage(me, id)
  if (!found || found.row.mediaKind !== 'poll' || !found.row.poll) return false
  const poll = JSON.parse(found.row.poll) as { choices: string[]; many: boolean }
  if (typeof choice !== 'number' || !Number.isInteger(choice) || choice < 0 || choice >= poll.choices.length) return false
  const mine = and(eq(pollVotes.messageId, found.row.id), eq(pollVotes.userId, me))
  const [had] = await db.select().from(pollVotes).where(and(mine, eq(pollVotes.choice, choice))).limit(1)
  if (had) await db.delete(pollVotes).where(and(mine, eq(pollVotes.choice, choice)))
  else {
    if (!poll.many) await db.delete(pollVotes).where(mine)
    await db.insert(pollVotes).values({ messageId: found.row.id, userId: me, choice }).onConflictDoNothing()
  }
  await tell(me, found.chat)
  return true
}

// A copy of a message I can see, sent to other conversations of mine.
export async function forward(me: string, id: unknown, targets: unknown, maySend: (chat: Chat) => Promise<boolean>) {
  const found = await findMessage(me, id)
  if (!found || found.row.deletedAt || found.row.mediaKind === 'event' || found.row.mediaKind === 'poll' || !Array.isArray(targets)) return 0
  let sent = 0
  for (const target of [...new Set(targets)].slice(0, MAX_FORWARD)) {
    if (typeof target !== 'string') continue
    const chat = await openChat(me, target)
    if (!chat || !(await maySend(chat))) continue
    const { row } = found
    const now = new Date()
    const timer = await timerOf(chat.key)
    await db.insert(messages).values({
      id: randomBytes(16).toString('hex'), senderId: me, recipientId: chat.other ?? me, crewId: chat.crew?.id ?? null,
      text: row.text, postId: row.postId, mediaUrl: row.mediaUrl, mediaKind: row.mediaKind, fileName: row.fileName,
      forwarded: true, createdAt: now, expiresAt: timer ? new Date(now.getTime() + timer * 1000) : null,
    })
    for (const person of await everyoneIn(me, chat)) changed(person)
    messageSent(me, chat, { id: row.id, text: row.text, mediaKind: row.mediaKind, postId: row.postId })
    sent += 1
  }
  return sent
}

export async function search(me: string, chatId: string, raw: unknown) {
  const words = typeof raw === 'string' ? raw.trim().slice(0, 60) : ''
  const chat = words ? await openChat(me, chatId) : null
  if (!chat) return []
  const like = `%${words.replace(/[\\%_]/g, '\\$&')}%`
  const rows = await db.select().from(messages)
    .where(and(inChat(me, chat), visible(me), isNull(messages.deletedAt), sql`coalesce(${messages.mediaKind}, '') <> 'event'`, sql`(${messages.text} like ${like} escape '\\' or ${messages.fileName} like ${like} escape '\\')`))
    .orderBy(desc(messages.createdAt)).limit(50)
  const hidden = await hiddenFrom(me)
  return present(me, rows.filter((r) => !hidden.has(r.senderId)), () => 'Relaying')
}

export async function starred(me: string, chatId: string) {
  const chat = await openChat(me, chatId)
  if (!chat) return []
  const rows = await db.select({ row: messages }).from(messageStars).innerJoin(messages, eq(messages.id, messageStars.messageId))
    .where(and(eq(messageStars.userId, me), inChat(me, chat), visible(me), isNull(messages.deletedAt))).orderBy(desc(messageStars.createdAt)).limit(100)
  return present(me, rows.map((r) => r.row as MessageRow), () => 'Relaying')
}

export async function setTimer(me: string, chatId: string, seconds: unknown) {
  const chat = await openChat(me, chatId)
  if (!chat || !TIMERS.includes(seconds as number)) return false
  if (chat.crew && chat.crew.whoEdits === 'admins' && chat.member.role === 'member') return false
  await db.insert(chatTimers).values({ chatKey: chat.key, seconds: seconds as number })
    .onConflictDoUpdate({ target: chatTimers.chatKey, set: { seconds: seconds as number } })
  await tell(me, chat)
  return true
}

export async function setChatPref(me: string, chatId: string, body: { pinned?: unknown; archived?: unknown; muted?: unknown }) {
  if (!(await openChat(me, chatId))) return false
  const next: { pinned?: boolean; archived?: boolean; muted?: boolean } = {}
  for (const key of ['pinned', 'archived', 'muted'] as const) if (typeof body[key] === 'boolean') next[key] = body[key]
  if (!Object.keys(next).length) return false
  await db.insert(chatPrefs).values({ userId: me, chatId, ...next }).onConflictDoUpdate({ target: [chatPrefs.userId, chatPrefs.chatId], set: next })
  changed(me)
  return true
}

// Removes the conversation's messages for me only. The others keep theirs.
export async function clearChat(me: string, chatId: string) {
  const chat = await openChat(me, chatId)
  if (!chat) return false
  const rows = await db.select({ id: messages.id }).from(messages).where(and(inChat(me, chat), visible(me)))
  for (let i = 0; i < rows.length; i += 200) {
    await db.insert(messageHidden).values(rows.slice(i, i + 200).map((r) => ({ userId: me, messageId: r.id }))).onConflictDoNothing()
  }
  await db.delete(chatPrefs).where(and(eq(chatPrefs.userId, me), eq(chatPrefs.chatId, chatId), isNull(chatPrefs.muted)))
  changed(me)
  return true
}
