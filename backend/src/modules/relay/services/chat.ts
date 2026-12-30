// What a conversation is. A chat id is either a person's id (one-to-one) or "crew-…".
import { and, eq, gt, inArray, isNull, notInArray, or, type SQL } from 'drizzle-orm'
import { db } from '../../../config/database.js'
import { chatTimers, crewMembers, crews, messageHidden, messagePins, messageReactions, messageStars, messages, pollVotes, users } from '../../../db/schema.js'
import { isBlockedEitherWay } from '../../social/services/safety.service.js'
import { changed } from './live.js'

export type MessageRow = typeof messages.$inferSelect
export type CrewRow = typeof crews.$inferSelect
export type MemberRow = typeof crewMembers.$inferSelect

export const isCrewId = (chatId: string) => chatId.startsWith('crew-')

export type Chat =
  | { crew: CrewRow; member: MemberRow; other?: undefined; key: string }
  | { crew?: undefined; member?: undefined; other: string; key: string }

const pairKey = (a: string, b: string) => `u:${[a, b].sort().join(':')}`

export async function membership(me: string, crewId: string) {
  const [row] = await db.select({ crew: crews, member: crewMembers }).from(crewMembers)
    .innerJoin(crews, eq(crews.id, crewMembers.crewId))
    .where(and(eq(crewMembers.crewId, crewId), eq(crewMembers.userId, me))).limit(1)
  return row ?? null
}

// The conversation, if I am part of it and may still use it.
export async function openChat(me: string, chatId: string): Promise<Chat | null> {
  if (isCrewId(chatId)) {
    const row = await membership(me, chatId)
    return row && { ...row, key: `c:${chatId}` }
  }
  if (chatId === me) return null
  const [person] = await db.select({ id: users.id }).from(users).where(eq(users.id, chatId)).limit(1)
  if (!person || (await isBlockedEitherWay(me, chatId))) return null
  return { other: chatId, key: pairKey(me, chatId) }
}

// The messages of one conversation that I may see. Someone who joins a Crew sees what comes after.
export function inChat(me: string, chat: Chat): SQL {
  const where = chat.crew
    ? and(eq(messages.crewId, chat.crew.id), gt(messages.createdAt, new Date(chat.member.joinedAt.getTime() - 1)))
    : and(isNull(messages.crewId), or(and(eq(messages.senderId, me), eq(messages.recipientId, chat.other)), and(eq(messages.senderId, chat.other), eq(messages.recipientId, me))))
  return where!
}

// Not expired and not deleted for me.
export const visible = (me: string) => and(
  or(isNull(messages.expiresAt), gt(messages.expiresAt, new Date())),
  // A sub-query, so it stays one request however long the list grows.
  notHidden(me),
)!

function notHidden(me: string) {
  const hidden = db.select({ id: messageHidden.messageId }).from(messageHidden).where(eq(messageHidden.userId, me))
  return notInArray(messages.id, hidden)
}

// One message, if it is in a conversation of mine and I can still see it.
export async function findMessage(me: string, id: unknown): Promise<{ row: MessageRow; chat: Chat; chatId: string } | null> {
  if (typeof id !== 'string') return null
  const [row] = await db.select().from(messages).where(and(eq(messages.id, id), visible(me))).limit(1)
  if (!row) return null
  if (!row.crewId && row.senderId !== me && row.recipientId !== me) return null
  const chatId = row.crewId ?? (row.senderId === me ? row.recipientId : row.senderId)
  const chat = await openChat(me, chatId)
  if (!chat || (chat.crew && row.createdAt < chat.member.joinedAt)) return null
  return { row, chat, chatId }
}

export async function everyoneIn(me: string, chat: Chat): Promise<string[]> {
  if (!chat.crew) return [me, chat.other]
  const rows = await db.select({ id: crewMembers.userId }).from(crewMembers).where(eq(crewMembers.crewId, chat.crew.id))
  return rows.map((r) => r.id)
}

export async function tell(me: string, chat: Chat) {
  for (const id of await everyoneIn(me, chat)) changed(id)
}

export async function timerOf(key: string): Promise<number> {
  const [row] = await db.select().from(chatTimers).where(eq(chatTimers.chatKey, key)).limit(1)
  return row?.seconds ?? 0
}

// Everything that hangs on messages goes with them.
export async function eraseMessages(ids: string[]) {
  for (let i = 0; i < ids.length; i += 200) {
    const part = ids.slice(i, i + 200)
    await db.batch([
      db.delete(messageReactions).where(inArray(messageReactions.messageId, part)),
      db.delete(messageHidden).where(inArray(messageHidden.messageId, part)),
      db.delete(messageStars).where(inArray(messageStars.messageId, part)),
      db.delete(messagePins).where(inArray(messagePins.messageId, part)),
      db.delete(pollVotes).where(inArray(pollVotes.messageId, part)),
      db.delete(messages).where(inArray(messages.id, part)),
    ])
  }
}
