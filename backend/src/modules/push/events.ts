// What a notification says, and who gets one. Every call is "fire and forget": a failure never stops the action itself.
import { and, eq, inArray } from 'drizzle-orm'
import { db } from '../../config/database.js'
import { chatPrefs, crewMembers, crews, posts, users } from '../../db/schema.js'
import { canSeePost } from '../posts/services/visibility.js'
import { getPreferences, type ActivityKind } from '../social/services/preferences.service.js'
import { hiddenFrom, isBlockedEitherWay } from '../social/services/safety.service.js'
import { send } from './push.service.js'

const later = (run: () => Promise<void>) => { void run().catch((error) => console.error('Notification failed:', error)) }

async function person(id: string) {
  const [row] = await db.select({ name: users.displayName, username: users.username }).from(users).where(eq(users.id, id)).limit(1)
  return row
}

const namesIn = (text: string) => [...new Set([...text.matchAll(/(?<![a-z0-9_])@([a-z0-9_]{3,30})(?![a-z0-9_])/gi)].map((m) => m[1].toLowerCase()))].slice(0, 20)

type Message = { id: string; text: string; mediaKind: string | null; postId: string | null }
const KINDS: Record<string, string> = { image: 'Sent a photo', video: 'Sent a video', voice: 'Sent a voice message', file: 'Sent a file', poll: 'Started a poll' }

export function messageSent(me: string, chat: { crew?: { id: string } | null; other?: string | null }, row: Message) {
  later(async () => {
    const sender = await person(me)
    if (!sender) return
    const hidden = await hiddenFrom(me)
    const body = row.text || (row.postId ? 'Shared a post' : KINDS[row.mediaKind ?? ''] ?? 'New message')
    if (!chat.crew) {
      const other = chat.other!
      if (other === me || hidden.has(other)) return
      const [pref] = await db.select({ muted: chatPrefs.muted }).from(chatPrefs).where(and(eq(chatPrefs.userId, other), eq(chatPrefs.chatId, me))).limit(1)
      if (pref?.muted) return
      await send([other], { title: sender.name, body, private: 'New message', url: `/relay/${me}`, tag: `chat:${me}` })
      return
    }
    const id = chat.crew.id
    const [crew] = await db.select({ name: crews.name }).from(crews).where(eq(crews.id, id)).limit(1)
    const members = await db.select({ userId: crewMembers.userId, muted: crewMembers.muted, username: users.username }).from(crewMembers)
      .innerJoin(users, eq(users.id, crewMembers.userId)).where(eq(crewMembers.crewId, id))
    const muted = new Set((await db.select({ userId: chatPrefs.userId }).from(chatPrefs).where(and(eq(chatPrefs.chatId, id), eq(chatPrefs.muted, true)))).map((r) => r.userId))
    const named = new Set(namesIn(row.text))
    const to = members.filter((m) => m.userId !== me && !m.muted && !muted.has(m.userId) && !hidden.has(m.userId))
    const note = { url: `/relay/${id}`, tag: `chat:${id}`, title: crew?.name ?? 'Crew' }
    await send(to.filter((m) => !named.has(m.username)).map((m) => m.userId), { ...note, body: `${sender.name}: ${body}`, private: 'New message' })
    await send(to.filter((m) => named.has(m.username)).map((m) => m.userId), { ...note, body: `${sender.name} mentioned you: ${body}`, private: `${sender.name} mentioned you` })
  })
}

// One person's notification about something another person did.
async function tellOne(to: string, me: string, kind: ActivityKind, note: { words: string; quote?: string; url: string; tag: string }) {
  if (to === me || (await isBlockedEitherWay(me, to))) return
  if ((await getPreferences(to)).activityOff.includes(kind)) return
  const actor = await person(me)
  if (!actor) return
  const plain = `${actor.name} ${note.words}`
  await send([to], { title: 'Hopomo', body: note.quote ? `${plain}: ${note.quote}` : plain, private: plain, url: note.url, tag: note.tag })
}

export function followed(me: string, target: string, requested: boolean) {
  later(() => tellOne(target, me, 'follow', { words: requested ? 'asked to follow you' : 'followed you', url: requested ? '/signature/activity' : `/signature/${me}`, tag: `follow:${me}` }))
}

async function authorOf(postId: string) {
  const [post] = await db.select({ authorId: posts.authorId }).from(posts).where(eq(posts.id, postId)).limit(1)
  return post?.authorId
}

export function postMarked(me: string, postId: string, kind: 'like' | 'repost') {
  later(async () => {
    const author = await authorOf(postId)
    if (author) await tellOne(author, me, kind, { words: kind === 'like' ? 'liked your post' : 'reposted your post', url: `/post/${postId}`, tag: `${kind}:${postId}` })
  })
}

async function mentioned(me: string, postId: string, text: string, skip: Set<string>) {
  const names = namesIn(text)
  if (!names.length) return
  const found = await db.select({ id: users.id }).from(users).where(inArray(users.username, names))
  for (const { id } of found) {
    if (skip.has(id) || !(await canSeePost(id, postId))) continue
    await tellOne(id, me, 'mention', { words: 'mentioned you', quote: text, url: `/post/${postId}`, tag: `mention:${postId}` })
  }
}

export function posted(me: string, postId: string, text: string) {
  later(() => mentioned(me, postId, text, new Set([me])))
}

export function commented(me: string, postId: string, text: string, parentAuthor?: string) {
  later(async () => {
    const author = await authorOf(postId)
    const told = new Set([me])
    const note = { quote: text, url: `/post/${postId}`, tag: `comment:${postId}` }
    if (parentAuthor && !told.has(parentAuthor) && (await canSeePost(parentAuthor, postId))) {
      told.add(parentAuthor)
      await tellOne(parentAuthor, me, 'comment', { ...note, words: 'replied to your comment' })
    }
    if (author && !told.has(author)) {
      told.add(author)
      await tellOne(author, me, 'comment', { ...note, words: 'commented on your post' })
    }
    await mentioned(me, postId, text, told)
  })
}
