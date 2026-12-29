// What a moderator can do: read reports, take a post down or put it back, suspend or restore an account.
// Every action is written to moderation_log with its reason. Private messages and emails are never shown.
import { randomBytes } from 'node:crypto'
import { and, desc, eq, inArray, isNotNull, isNull } from 'drizzle-orm'
import { db } from '../../../config/database.js'
import { moderationLog, posts, reports, sessions, users } from '../../../db/schema.js'

export const ACTIONS = ['remove', 'restore', 'suspend', 'unsuspend', 'dismiss'] as const
export type Action = (typeof ACTIONS)[number]
export const MAX_NOTE_LENGTH = 300

type UserRow = typeof users.$inferSelect

export async function listReports(done: boolean) {
  const rows = await db.select().from(reports)
    .where(done ? isNotNull(reports.resolvedAt) : isNull(reports.resolvedAt))
    .orderBy(desc(reports.createdAt)).limit(100)
  const postIds = rows.filter((r) => r.targetType === 'post').map((r) => r.targetId)
  const found = postIds.length ? await db.select().from(posts).where(inArray(posts.id, postIds)) : []
  const userIds = [...new Set([...rows.map((r) => r.reporterId), ...rows.filter((r) => r.targetType === 'user').map((r) => r.targetId), ...found.map((p) => p.authorId)])]
  const people = userIds.length ? await db.select().from(users).where(inArray(users.id, userIds)) : []
  const person = (u?: UserRow) => u && { id: u.id, username: u.username, displayName: u.displayName, suspended: !!u.suspendedAt, admin: u.role === 'admin' }

  return rows.map((r) => {
    const post = r.targetType === 'post' ? found.find((p) => p.id === r.targetId) : undefined
    const aboutId = r.targetType === 'user' ? r.targetId : post?.authorId
    return {
      id: r.id,
      type: r.targetType,
      reason: r.reason,
      createdAt: r.createdAt.getTime(),
      resolution: r.resolution ?? undefined,
      reporter: person(people.find((u) => u.id === r.reporterId)),
      about: person(people.find((u) => u.id === aboutId)),
      post: post && { id: post.id, kind: post.kind, text: post.text, mediaUrl: post.mediaUrl ?? undefined, posterUrl: post.posterUrl ?? undefined, removed: !!post.removedAt },
    }
  })
}

export async function listLog() {
  const rows = await db.select().from(moderationLog).orderBy(desc(moderationLog.createdAt)).limit(100)
  const ids = [...new Set(rows.map((r) => r.adminId))]
  const admins = ids.length ? await db.select().from(users).where(inArray(users.id, ids)) : []
  return rows.map((r) => ({
    id: r.id, action: r.action, type: r.targetType, note: r.note, snapshot: r.snapshot,
    admin: admins.find((u) => u.id === r.adminId)?.username ?? 'deleted account',
    createdAt: r.createdAt.getTime(),
  }))
}

/** Acts on one report. Returns a message when it cannot be done. */
export async function actOnReport(adminId: string, reportId: string, action: unknown, raw: unknown): Promise<string | undefined> {
  if (!ACTIONS.includes(action as Action)) return 'That action is not known.'
  const note = typeof raw === 'string' ? raw.trim().slice(0, MAX_NOTE_LENGTH) : ''
  // Taking something away needs a written reason.
  if ((action === 'remove' || action === 'suspend') && !note) return 'Write the reason first.'

  const [report] = await db.select().from(reports).where(eq(reports.id, reportId)).limit(1)
  if (!report) return 'That report no longer exists.'
  const [post] = report.targetType === 'post' ? await db.select().from(posts).where(eq(posts.id, report.targetId)).limit(1) : []
  const aboutId = report.targetType === 'user' ? report.targetId : post?.authorId
  const [about] = aboutId ? await db.select().from(users).where(eq(users.id, aboutId)).limit(1) : []

  const now = new Date()
  let target: { type: 'post' | 'user'; id: string; snapshot: string } = { type: report.targetType, id: report.targetId, snapshot: '' }

  if (action === 'remove' || action === 'restore') {
    if (!post) return 'That post no longer exists.'
    await db.update(posts).set({ removedAt: action === 'remove' ? now : null }).where(eq(posts.id, post.id))
    target = { type: 'post', id: post.id, snapshot: `@${about?.username ?? '?'}: ${post.text}\n${post.mediaUrl ?? ''}`.trim() }
  } else if (action === 'suspend' || action === 'unsuspend') {
    if (!about) return 'That account no longer exists.'
    if (action === 'suspend' && about.role === 'admin') return 'An admin account cannot be suspended.'
    await db.update(users).set({ suspendedAt: action === 'suspend' ? now : null }).where(eq(users.id, about.id))
    // Signed out at once, on every device.
    if (action === 'suspend') await db.delete(sessions).where(eq(sessions.userId, about.id))
    target = { type: 'user', id: about.id, snapshot: `@${about.username} (${about.displayName})` }
  }

  // One decision answers every open report about the same thing.
  if (action === 'remove' || action === 'suspend' || action === 'dismiss') {
    await db.update(reports).set({ resolvedAt: now, resolution: action })
      .where(and(eq(reports.targetType, report.targetType), eq(reports.targetId, report.targetId), isNull(reports.resolvedAt)))
  }
  await db.insert(moderationLog).values({ id: randomBytes(16).toString('hex'), adminId, action: action as Action, targetType: target.type, targetId: target.id, note, snapshot: target.snapshot, createdAt: now })
}
