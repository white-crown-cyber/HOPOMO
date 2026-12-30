// What a moderator can do: read reports, take content down (a post can be put back), suspend or restore an account.
// Every action is written to moderation_log with its reason. Of private messages only a reported one is shown; emails are never shown.
import { randomBytes } from 'node:crypto'
import { and, desc, eq, inArray, isNotNull, isNull, lt, or } from 'drizzle-orm'
import { db } from '../../../config/database.js'
import { commentLikes, crews, messages, moderationLog, postComments, posts, reports, sessions, stories, storyViews, users } from '../../../db/schema.js'
import { eraseMessages } from '../../relay/services/chat.js'
import { deleteCrew } from '../../relay/services/crew.service.js'
import { deleteMediaFile } from '../../media/services/storage.service.js'

export const ACTIONS = ['remove', 'restore', 'suspend', 'unsuspend', 'dismiss'] as const
export type Action = (typeof ACTIONS)[number]
export const MAX_NOTE_LENGTH = 300

type UserRow = typeof users.$inferSelect

// Dealt-with reports (and the copies in them) are thrown away after this long.
export const KEEP_REPORTS_MS = 90 * 24 * 60 * 60 * 1000

export async function listReports(done: boolean) {
  await db.delete(reports).where(lt(reports.resolvedAt, new Date(Date.now() - KEEP_REPORTS_MS)))
  const rows = await db.select().from(reports)
    .where(done ? isNotNull(reports.resolvedAt) : isNull(reports.resolvedAt))
    .orderBy(desc(reports.createdAt)).limit(100)
  const ids = (type: (typeof rows)[number]['targetType']) => rows.filter((r) => r.targetType === type).map((r) => r.targetId)
  const [found, comments, shownStories, sent, groups] = await Promise.all([
    db.select().from(posts).where(inArray(posts.id, ids('post'))),
    db.select({ id: postComments.id }).from(postComments).where(inArray(postComments.id, ids('comment'))),
    db.select({ id: stories.id }).from(stories).where(inArray(stories.id, ids('story'))),
    db.select({ id: messages.id }).from(messages).where(inArray(messages.id, ids('message'))),
    db.select({ id: crews.id }).from(crews).where(inArray(crews.id, ids('crew'))),
  ])
  const still = new Set([...comments, ...shownStories, ...sent, ...groups].map((r) => r.id))
  const aboutOf = (r: (typeof rows)[number]) => r.aboutId ?? (r.targetType === 'user' ? r.targetId : found.find((p) => p.id === r.targetId)?.authorId)
  const userIds = [...new Set(rows.flatMap((r) => [r.reporterId, aboutOf(r) ?? r.reporterId]))]
  const people = userIds.length ? await db.select().from(users).where(inArray(users.id, userIds)) : []
  const person = (u?: UserRow) => u && { id: u.id, username: u.username, displayName: u.displayName, suspended: !!u.suspendedAt, admin: u.role === 'admin' }

  return rows.map((r) => {
    const post = r.targetType === 'post' ? found.find((p) => p.id === r.targetId) : undefined
    return {
      id: r.id,
      type: r.targetType,
      reason: r.reason,
      createdAt: r.createdAt.getTime(),
      resolution: r.resolution ?? undefined,
      reporter: person(people.find((u) => u.id === r.reporterId)),
      about: person(people.find((u) => u.id === aboutOf(r))),
      post: post && { id: post.id, kind: post.kind, text: post.text, mediaUrl: post.mediaUrl ?? undefined, posterUrl: post.posterUrl ?? undefined, removed: !!post.removedAt },
      // The copy taken when it was reported, and whether a comment, story or message still exists.
      copy: r.targetType === 'post' || r.targetType === 'user' ? (post ? undefined : r.snapshot ?? undefined) : r.snapshot ?? undefined,
      exists: still.has(r.targetId),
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
  const aboutId = report.aboutId ?? (report.targetType === 'user' ? report.targetId : post?.authorId)
  const [about] = aboutId ? await db.select().from(users).where(eq(users.id, aboutId)).limit(1) : []

  const now = new Date()
  let target = { type: report.targetType, id: report.targetId, snapshot: report.snapshot ?? '' }

  if (action === 'remove' || action === 'restore') {
    const id = report.targetId
    if (report.targetType === 'post') {
      if (!post) return 'That post no longer exists.'
      await db.update(posts).set({ removedAt: action === 'remove' ? now : null }).where(eq(posts.id, post.id))
      target = { type: 'post', id: post.id, snapshot: `@${about?.username ?? '?'}: ${post.text}\n${post.mediaUrl ?? ''}`.trim() }
    } else if (action === 'restore' || report.targetType === 'user') {
      return 'Only a removed post can be restored.'
    } else if (report.targetType === 'comment') {
      // Its replies go with it.
      const gone = db.select({ id: postComments.id }).from(postComments).where(or(eq(postComments.id, id), eq(postComments.parentId, id)))
      await db.batch([
        db.delete(commentLikes).where(inArray(commentLikes.commentId, gone)),
        db.delete(postComments).where(eq(postComments.parentId, id)),
        db.delete(postComments).where(eq(postComments.id, id)),
      ])
    } else if (report.targetType === 'story') {
      const [story] = await db.select().from(stories).where(eq(stories.id, id)).limit(1)
      await db.batch([db.delete(storyViews).where(eq(storyViews.storyId, id)), db.delete(stories).where(eq(stories.id, id))])
      if (story) void deleteMediaFile(story.mediaUrl)
    } else if (report.targetType === 'crew') {
      await deleteCrew(id)
    } else {
      await eraseMessages([id])
    }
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
