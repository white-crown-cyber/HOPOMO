// Blocking and reporting.
import { randomBytes } from 'node:crypto'
import { and, desc, eq, or, isNotNull } from 'drizzle-orm'
import { db } from '../../../config/database.js'
import { blocks, crewMembers, followRequests, follows, postComments, posts, reports, users } from '../../../db/schema.js'
import { pictureUrl } from '../../../shared/pictures.js'
import { findMessage, membership } from '../../relay/services/chat.js'
import { canSeePost } from '../../posts/services/visibility.js'
import { seenStory } from '../../stories/services/stories.service.js'

export const MAX_REASON_LENGTH = 300

const pair = (from: string, to: string) => and(eq(blocks.blockerId, from), eq(blocks.blockedId, to))

export async function isBlockedEitherWay(a: string, b: string) {
  const [row] = await db.select({ id: blocks.blockerId }).from(blocks).where(or(pair(a, b), pair(b, a))).limit(1)
  return !!row
}

// Everyone I blocked or who blocked me.
export async function hiddenFrom(me: string): Promise<Set<string>> {
  const rows = await db.select().from(blocks).where(or(eq(blocks.blockerId, me), eq(blocks.blockedId, me)))
  // Suspended accounts are hidden the same way.
  const suspended = await db.select({ id: users.id }).from(users).where(isNotNull(users.suspendedAt))
  return new Set([...rows.map((r) => (r.blockerId === me ? r.blockedId : r.blockerId)), ...suspended.map((u) => u.id)])
}

export async function setBlock(me: string, target: string, on: boolean): Promise<boolean> {
  if (me === target) return false
  if (!on) {
    await db.delete(blocks).where(pair(me, target))
    return true
  }
  const [person] = await db.select({ id: users.id }).from(users).where(eq(users.id, target)).limit(1)
  if (!person) return false
  // Blocking also ends every follow and follow request between us, both ways.
  await db.batch([
    db.insert(blocks).values({ blockerId: me, blockedId: target, createdAt: new Date() }).onConflictDoNothing(),
    db.delete(follows).where(or(and(eq(follows.followerId, me), eq(follows.followeeId, target)), and(eq(follows.followerId, target), eq(follows.followeeId, me)))),
    db.delete(followRequests).where(or(and(eq(followRequests.requesterId, me), eq(followRequests.targetId, target)), and(eq(followRequests.requesterId, target), eq(followRequests.targetId, me)))),
  ])
  return true
}

export async function listBlocked(me: string) {
  const rows = await db.select({ user: users }).from(blocks).innerJoin(users, eq(users.id, blocks.blockedId))
    .where(eq(blocks.blockerId, me)).orderBy(desc(blocks.createdAt)).limit(500)
  return rows.map((r) => ({ id: r.user.id, username: r.user.username, displayName: r.user.displayName, avatarUrl: pictureUrl(r.user.id, r.user.avatarUrl, r.user.updatedAt, 'avatar') }))
}

export const REPORT_TYPES = ['post', 'user', 'comment', 'story', 'message', 'crew'] as const
export type ReportType = (typeof REPORT_TYPES)[number]

const copy = (text: string | null, media?: string | null) => [text, media].filter(Boolean).join('\n')

// What is being reported: whose it is and a copy of it. Only something I can see, and never my own.
async function reportable(me: string, type: ReportType, id: string): Promise<{ aboutId: string; content: string } | null> {
  if (type === 'user') {
    const [person] = await db.select({ id: users.id }).from(users).where(eq(users.id, id)).limit(1)
    return person ? { aboutId: id, content: '' } : null
  }
  if (type === 'post') {
    const [post] = await db.select().from(posts).where(eq(posts.id, id)).limit(1)
    return post && (await canSeePost(me, id)) ? { aboutId: post.authorId, content: copy(post.text, post.mediaUrl) } : null
  }
  if (type === 'comment') {
    const [comment] = await db.select().from(postComments).where(eq(postComments.id, id)).limit(1)
    return comment && (await canSeePost(me, comment.postId)) ? { aboutId: comment.authorId, content: comment.text } : null
  }
  if (type === 'story') {
    const story = await seenStory(me, id)
    return story ? { aboutId: story.authorId, content: story.mediaUrl } : null
  }
  if (type === 'crew') {
    const found = await membership(me, id)
    if (!found) return null
    const [owner] = await db.select({ id: crewMembers.userId }).from(crewMembers).where(and(eq(crewMembers.crewId, id), eq(crewMembers.role, 'owner'))).limit(1)
    return owner ? { aboutId: owner.id, content: copy(`Crew "${found.crew.name}" ${found.crew.description}`, found.crew.photoUrl) } : null
  }
  // A message can only be reported by someone it was sent to.
  const found = await findMessage(me, id)
  return found && found.row.senderId !== me ? { aboutId: found.row.senderId, content: copy(found.row.text, found.row.mediaUrl) } : null
}

// Reporting the same thing again replaces the reason.
export async function addReport(me: string, type: unknown, targetId: unknown, raw: unknown): Promise<boolean> {
  const reason = typeof raw === 'string' ? raw.trim().slice(0, MAX_REASON_LENGTH) : ''
  if (!reason || typeof targetId !== 'string' || !REPORT_TYPES.includes(type as ReportType)) return false
  const found = await reportable(me, type as ReportType, targetId)
  if (!found || found.aboutId === me) return false
  const [about] = await db.select({ username: users.username, displayName: users.displayName }).from(users).where(eq(users.id, found.aboutId)).limit(1)
  const snapshot = `@${about?.username ?? '?'}${type === 'user' ? ` (${about?.displayName ?? ''})` : `: ${found.content}`}`
  const createdAt = new Date()
  await db.insert(reports).values({ id: randomBytes(16).toString('hex'), reporterId: me, targetType: type as ReportType, targetId, aboutId: found.aboutId, snapshot, reason, createdAt })
    .onConflictDoUpdate({ target: [reports.reporterId, reports.targetType, reports.targetId], set: { reason, snapshot, createdAt, resolvedAt: null, resolution: null } })
  return true
}
