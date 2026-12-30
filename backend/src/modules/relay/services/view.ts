// Turns stored messages into what one person's app shows: reactions, replies, polls, stars.
import { inArray, eq, and } from 'drizzle-orm'
import { db } from '../../../config/database.js'
import { messageReactions, messageStars, messages, pollVotes, users } from '../../../db/schema.js'
import type { MessageRow } from './chat.js'

export type Status = 'Relaying' | 'Received' | 'Seen'

const summary = (row: MessageRow) =>
  row.deletedAt ? 'Deleted message'
    : row.mediaKind === 'photo' ? 'Photo' : row.mediaKind === 'video' ? 'Video' : row.mediaKind === 'voice' ? 'Voice message'
      : row.mediaKind === 'file' ? row.fileName ?? 'File' : row.mediaKind === 'poll' ? `Poll: ${row.text}` : row.postId ? 'Shared a post' : row.text

export async function present(me: string, rows: MessageRow[], statusOf: (row: MessageRow) => Status, hidden: Set<string> = new Set()) {
  const ids = rows.map((r) => r.id)
  const replyIds = rows.flatMap((r) => (r.replyTo ? [r.replyTo] : []))
  const [reactions, stars, votes, quoted] = await Promise.all([
    ids.length ? db.select().from(messageReactions).where(inArray(messageReactions.messageId, ids)) : [],
    ids.length ? db.select().from(messageStars).where(and(eq(messageStars.userId, me), inArray(messageStars.messageId, ids))) : [],
    ids.length ? db.select().from(pollVotes).where(inArray(pollVotes.messageId, ids)) : [],
    replyIds.length ? db.select().from(messages).where(inArray(messages.id, replyIds)) : [],
  ])
  const senderIds = [...new Set([...rows, ...quoted].map((r) => r.senderId))]
  const names = new Map((senderIds.length ? await db.select({ id: users.id, name: users.displayName }).from(users).where(inArray(users.id, senderIds)) : []).map((u) => [u.id, u.name]))
  const starred = new Set(stars.map((s) => s.messageId))

  return rows.map((row) => {
    const fromMe = row.senderId === me
    const gone = !!row.deletedAt
    const reply = row.replyTo ? quoted.find((q) => q.id === row.replyTo) : undefined
    const mine = reactions.filter((r) => r.messageId === row.id && !hidden.has(r.userId))
    const emojis = [...new Set(mine.map((r) => r.emoji))]
    const poll = !gone && row.mediaKind === 'poll' && row.poll ? (JSON.parse(row.poll) as { choices: string[]; many: boolean }) : undefined
    const cast = poll ? votes.filter((v) => v.messageId === row.id) : []
    return {
      id: row.id,
      fromMe,
      senderId: row.senderId,
      senderName: names.get(row.senderId) ?? 'Someone',
      text: row.text,
      postId: row.postId ?? undefined,
      mediaUrl: row.mediaUrl ?? undefined,
      mediaKind: row.mediaKind ?? undefined,
      fileName: row.fileName ?? undefined,
      createdAt: row.createdAt.getTime(),
      status: fromMe ? statusOf(row) : undefined,
      deleted: gone || undefined,
      edited: !!row.editedAt && !gone || undefined,
      forwarded: !!row.forwarded && !gone || undefined,
      starred: starred.has(row.id) || undefined,
      expiresAt: row.expiresAt?.getTime(),
      reply: reply && !gone && !hidden.has(reply.senderId) ? { id: reply.id, name: reply.senderId === me ? 'You' : names.get(reply.senderId) ?? 'Someone', text: summary(reply).slice(0, 120) } : undefined,
      reactions: emojis.length ? emojis.map((emoji) => ({ emoji, count: mine.filter((r) => r.emoji === emoji).length, mine: mine.some((r) => r.emoji === emoji && r.userId === me) })) : undefined,
      poll: poll && {
        many: poll.many,
        voters: new Set(cast.map((v) => v.userId)).size,
        choices: poll.choices.map((text, i) => ({ text, votes: cast.filter((v) => v.choice === i).length, mine: cast.some((v) => v.choice === i && v.userId === me) })),
      },
      preview: summary(row),
    }
  })
}
