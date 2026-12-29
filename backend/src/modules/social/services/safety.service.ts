// Blocking and reporting.
import { randomBytes } from 'node:crypto'
import { and, desc, eq, or, isNotNull } from 'drizzle-orm'
import { db } from '../../../config/database.js'
import { blocks, followRequests, follows, posts, reports, users } from '../../../db/schema.js'
import { canSeePost } from '../../posts/services/visibility.js'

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
  return rows.map((r) => ({ id: r.user.id, username: r.user.username, displayName: r.user.displayName, avatarUrl: r.user.avatarUrl }))
}

// Reporting the same thing again replaces the reason.
export async function addReport(me: string, type: unknown, targetId: unknown, raw: unknown): Promise<boolean> {
  const reason = typeof raw === 'string' ? raw.trim().slice(0, MAX_REASON_LENGTH) : ''
  if (!reason || typeof targetId !== 'string' || (type !== 'post' && type !== 'user')) return false
  if (type === 'user') {
    const [person] = await db.select({ id: users.id }).from(users).where(eq(users.id, targetId)).limit(1)
    if (!person || targetId === me) return false
  } else {
    const [post] = await db.select({ authorId: posts.authorId }).from(posts).where(eq(posts.id, targetId)).limit(1)
    if (!post || post.authorId === me || !(await canSeePost(me, targetId))) return false
  }
  const createdAt = new Date()
  await db.insert(reports).values({ id: randomBytes(16).toString('hex'), reporterId: me, targetType: type, targetId, reason, createdAt })
    .onConflictDoUpdate({ target: [reports.reporterId, reports.targetType, reports.targetId], set: { reason, createdAt, resolvedAt: null, resolution: null } })
  return true
}
