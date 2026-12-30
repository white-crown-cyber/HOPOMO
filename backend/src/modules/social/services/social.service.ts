// Follows, likes and comments.
import { randomBytes } from 'node:crypto'
import { and, asc, count, desc, eq, gt, inArray, isNull, ne, or, sql } from 'drizzle-orm'
import { db } from '../../../config/database.js'
import { commentLikes, followRequests, follows, hiddenPosts, postComments, postLikes, postReposts, postSaves, posts, readNotes, signatureVisits, users } from '../../../db/schema.js'
import { pictureUrl } from '../../../shared/pictures.js'
import { isVerifiedAccount } from '../../../shared/security/verified.js'

import { hiddenFrom, isBlockedEitherWay, listBlocked } from './safety.service.js'
import { allows, getPreferences, type ActivityKind } from './preferences.service.js'
import { canSeePost, notBlocked, visibleTo } from '../../posts/services/visibility.js'
import { commented, followed, postMarked } from '../../push/events.js'

export const MAX_COMMENT_LENGTH = 300

// Only public fields leave the server: never the email or phone number.
export function toPerson(u: typeof users.$inferSelect) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    avatarUrl: pictureUrl(u.id, u.avatarUrl, u.updatedAt, 'avatar'),
    bannerUrl: pictureUrl(u.id, u.bannerUrl, u.updatedAt, 'banner'),
    bio: u.bio,
    location: u.location,
    isPrivate: !!u.isPrivate,
    verified: isVerifiedAccount(u.email, u.emailVerifiedAt),
    joinedAt: u.createdAt.getTime(),
  }
}

async function userExists(id: string) {
  const [row] = await db.select({ id: users.id }).from(users).where(eq(users.id, id)).limit(1)
  return !!row
}

const followPair = (from: string, to: string) => and(eq(follows.followerId, from), eq(follows.followeeId, to))
const requestPair = (from: string, to: string) => and(eq(followRequests.requesterId, from), eq(followRequests.targetId, to))

// Following a private Signature only asks: they decide.
export async function setFollow(me: string, target: string, on: boolean): Promise<'following' | 'requested' | 'none' | null> {
  if (me === target) return null
  if (!on) {
    await db.delete(follows).where(followPair(me, target))
    await db.delete(followRequests).where(requestPair(me, target))
    return 'none'
  }
  if (await isBlockedEitherWay(me, target)) return null
  const [person] = await db.select({ isPrivate: users.isPrivate }).from(users).where(eq(users.id, target)).limit(1)
  if (!person) return null
  const [already] = await db.select().from(follows).where(followPair(me, target)).limit(1)
  if (already) return 'following'
  if (person.isPrivate) {
    const asked = await db.insert(followRequests).values({ requesterId: me, targetId: target, createdAt: new Date() }).onConflictDoNothing().returning()
    if (asked.length) followed(me, target, true)
    return 'requested'
  }
  const added = await db.insert(follows).values({ followerId: me, followeeId: target, createdAt: new Date() }).onConflictDoNothing().returning()
  if (added.length) followed(me, target, false)
  return 'following'
}

// Only the person who was asked can answer: "me" is always the target.
export async function answerFollowRequest(me: string, requester: string, accept: boolean): Promise<boolean> {
  const [waiting] = await db.select().from(followRequests).where(requestPair(requester, me)).limit(1)
  if (!waiting) return false
  if (accept) await db.insert(follows).values({ followerId: requester, followeeId: me, createdAt: new Date() }).onConflictDoNothing()
  await db.delete(followRequests).where(requestPair(requester, me))
  return true
}

export async function removeFollower(me: string, follower: string): Promise<boolean> {
  await db.delete(follows).where(followPair(follower, me))
  return true
}

export async function setPrivate(me: string, on: boolean): Promise<boolean> {
  await db.update(users).set({ isPrivate: on ? 1 : 0, updatedAt: new Date() }).where(eq(users.id, me))
  // Going public lets everyone who was waiting in.
  if (!on) {
    const waiting = await db.select().from(followRequests).where(eq(followRequests.targetId, me))
    for (const request of waiting) await answerFollowRequest(me, request.requesterId, true)
  }
  return true
}

export async function setLike(me: string, postId: string, on: boolean): Promise<boolean> {
  if (on) {
    if (!(await canSeePost(me, postId))) return false
    const added = await db.insert(postLikes).values({ postId, userId: me, createdAt: new Date() }).onConflictDoNothing().returning()
    if (added.length) postMarked(me, postId, 'like')
  } else {
    await db.delete(postLikes).where(and(eq(postLikes.postId, postId), eq(postLikes.userId, me)))
  }
  return true
}

// Saving (only I know) and reposting. Both only for posts I can see; undoing always works.
async function setMark(table: typeof postSaves | typeof postReposts, me: string, postId: string, on: boolean): Promise<boolean> {
  if (on) {
    if (!(await canSeePost(me, postId))) return false
    await db.insert(table).values({ postId, userId: me, createdAt: new Date() }).onConflictDoNothing()
  } else {
    await db.delete(table).where(and(eq(table.postId, postId), eq(table.userId, me)))
  }
  return true
}
export const setSave = (me: string, postId: string, on: boolean) => setMark(postSaves, me, postId, on)
export const MAX_NOTE_LENGTH = 200

// A repost may carry a few words. Reposting again changes them.
export async function setRepost(me: string, postId: string, on: boolean, raw?: unknown): Promise<boolean> {
  if (!(await setMark(postReposts, me, postId, on))) return false
  if (on) postMarked(me, postId, 'repost')
  if (on && typeof raw === 'string') {
    await db.update(postReposts).set({ note: raw.trim().slice(0, MAX_NOTE_LENGTH) || null })
      .where(and(eq(postReposts.postId, postId), eq(postReposts.userId, me)))
  }
  return true
}

export const COMMENT_PAGE = 50

// Comments come a page at a time, oldest first, each with all its replies. "after" is the last comment of the page before.
export async function listComments(me: string, postId: string, after?: unknown) {
  if (!(await canSeePost(me, postId))) return { comments: [] }
  const [last] = typeof after === 'string' && after ? await db.select().from(postComments).where(eq(postComments.id, after)).limit(1) : []
  const find = () => db.select({ comment: postComments, author: users }).from(postComments).innerJoin(users, eq(postComments.authorId, users.id))
  const visible = and(eq(postComments.postId, postId), notBlocked(me, postComments.authorId))
  const found = await find()
    .where(and(visible, isNull(postComments.parentId), last && or(gt(postComments.createdAt, last.createdAt), and(eq(postComments.createdAt, last.createdAt), gt(postComments.id, last.id)))))
    .orderBy(asc(postComments.createdAt), asc(postComments.id))
    .limit(COMMENT_PAGE + 1)
  const top = found.slice(0, COMMENT_PAGE)
  // Replies to a hidden comment (blocked person) stay hidden, because only shown comments are asked for.
  const replies = top.length ? await find().where(and(visible, inArray(postComments.parentId, top.map((r) => r.comment.id)))).orderBy(asc(postComments.createdAt)) : []
  const rows = [...top, ...replies]
  const ids = rows.map((r) => r.comment.id)
  const likes = ids.length ? await db.select().from(commentLikes).where(inArray(commentLikes.commentId, ids)) : []
  const comments = rows.map((r) => ({
      id: r.comment.id,
      authorId: r.comment.authorId,
      author: toPerson(r.author),
      text: r.comment.text,
      parentId: r.comment.parentId ?? undefined,
      likes: likes.filter((l) => l.commentId === r.comment.id).length,
      likedByMe: likes.some((l) => l.commentId === r.comment.id && l.userId === me),
      createdAt: r.comment.createdAt.getTime(),
  }))
  return { comments, next: found.length > COMMENT_PAGE ? top[top.length - 1].comment.id : undefined }
}

// A comment on a post I may see, by someone neither of us blocked.
async function seenComment(me: string, commentId: string) {
  const [comment] = await db.select().from(postComments).where(eq(postComments.id, commentId)).limit(1)
  if (!comment || !(await canSeePost(me, comment.postId)) || (await isBlockedEitherWay(me, comment.authorId))) return null
  return comment
}

export async function addComment(me: string, postId: string, raw: unknown, replyTo?: unknown) {
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (!text || text.length > MAX_COMMENT_LENGTH || !(await canSeePost(me, postId))) return null
  const [post] = await db.select({ authorId: posts.authorId }).from(posts).where(eq(posts.id, postId)).limit(1)
  if (!post || !(await allows(post.authorId, me, 'commentFrom'))) return null
  let parentId: string | null = null
  let parentAuthor: string | undefined
  if (typeof replyTo === 'string' && replyTo) {
    const parent = await seenComment(me, replyTo)
    if (!parent || parent.postId !== postId) return null
    parentId = parent.parentId ?? parent.id // replies stay one level deep
    parentAuthor = parent.authorId
  }
  const row = { id: randomBytes(16).toString('hex'), postId, authorId: me, text, parentId, createdAt: new Date() }
  await db.insert(postComments).values(row)
  commented(me, postId, text, parentAuthor)
  return { id: row.id, authorId: me, text, parentId: parentId ?? undefined, likes: 0, likedByMe: false, createdAt: row.createdAt.getTime() }
}

// "Not interested": the post stays out of my feed.
export async function hidePost(me: string, postId: string): Promise<boolean> {
  if (!(await canSeePost(me, postId))) return false
  await db.insert(hiddenPosts).values({ userId: me, postId, createdAt: new Date() }).onConflictDoNothing()
  return true
}

export async function setCommentLike(me: string, commentId: string, on: boolean): Promise<boolean> {
  if (!on) {
    await db.delete(commentLikes).where(and(eq(commentLikes.commentId, commentId), eq(commentLikes.userId, me)))
    return true
  }
  if (!(await seenComment(me, commentId))) return false
  await db.insert(commentLikes).values({ commentId, userId: me, createdAt: new Date() }).onConflictDoNothing()
  return true
}

async function followCounts(userId: string) {
  const [[followers], [following]] = await Promise.all([
    db.select({ n: count() }).from(follows).where(eq(follows.followeeId, userId)),
    db.select({ n: count() }).from(follows).where(eq(follows.followerId, userId)),
  ])
  return { followers: followers.n, following: following.n }
}

// My own numbers plus everyone I follow or who follows me.
export async function getMyCircle(me: string) {
  const [mine, theirs, [self], asked] = await Promise.all([
    db.select({ id: follows.followeeId }).from(follows).where(eq(follows.followerId, me)),
    db.select({ id: follows.followerId }).from(follows).where(eq(follows.followeeId, me)),
    db.select().from(users).where(eq(users.id, me)).limit(1),
    db.select({ id: followRequests.targetId }).from(followRequests).where(eq(followRequests.requesterId, me)),
  ])
  const following = mine.map((r) => r.id)
  const followers = new Set(theirs.map((r) => r.id))
  const ids = [...new Set([...following, ...followers])]
  const rows = ids.length ? await db.select().from(users).where(inArray(users.id, ids)) : []
  return {
    following,
    followerCount: followers.size,
    requested: asked.map((r) => r.id),
    isPrivate: !!self?.isPrivate,
    joinedAt: self?.createdAt.getTime() ?? null,
    people: rows.map((u) => ({ ...toPerson(u), followsMe: followers.has(u.id) })),
  }
}

export async function getPerson(me: string, id: string) {
  const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1)
  if (!row) return null
  const hidden = (await hiddenFrom(me)).has(id)
  // If they blocked me they look gone; if I blocked them I can still open the page and undo it.
  const mine = hidden && (await listBlocked(me)).some((p) => p.id === id)
  if (hidden && !mine) return null
  const [counts, relation, [asked]] = await Promise.all([
    followCounts(id),
    db.select().from(follows).where(inArray(follows.followerId, [me, id])),
    db.select().from(followRequests).where(requestPair(me, id)).limit(1),
  ])
  return {
    ...toPerson(row),
    ...counts,
    followsMe: relation.some((r) => r.followerId === id && r.followeeId === me),
    followedByMe: relation.some((r) => r.followerId === me && r.followeeId === id),
    requestedByMe: !!asked,
    blockedByMe: mine,
  }
}

// Finds people by Signature Name or Signature ID. Email and phone are never searched.
export async function searchPeople(me: string, raw: unknown) {
  const query = typeof raw === 'string' ? raw.trim().replace(/^@/, '').slice(0, 50).toLowerCase() : ''
  if (!query) return []
  const like = `%${query.replace(/[\\%_]/g, '\\$&')}%`
  const rows = await db
    .select()
    .from(users)
    .where(and(
      ne(users.id, me),
      notBlocked(me, users.id),
      // Unfinished sign-ups stay hidden.
      sql`${users.emailVerifiedAt} is not null`,
      or(sql`lower(${users.username}) like ${like} escape '\\'`, sql`lower(${users.displayName}) like ${like} escape '\\'`),
    ))
    .limit(20)
  return rows.map(toPerson)
}

export async function recordVisit(me: string, ownerId: string): Promise<boolean> {
  if (me === ownerId || !(await userExists(ownerId)) || (await isBlockedEitherWay(me, ownerId))) return false
  const visitedAt = new Date()
  await db.insert(signatureVisits).values({ ownerId, visitorId: me, visitedAt })
    .onConflictDoUpdate({ target: [signatureVisits.ownerId, signatureVisits.visitorId], set: { visitedAt } })
  return true
}

// Follows, likes and comments by other people, and who visited. Always only my own.
export async function getActivity(me: string) {
  const myComments = db.select({ id: postComments.id }).from(postComments).where(eq(postComments.authorId, me))
  const [self] = await db.select({ username: users.username }).from(users).where(eq(users.id, me)).limit(1)
  const name = self?.username ?? ''
  // "_" matches any letter in LIKE, so it is escaped; the pattern below then checks the whole name.
  const mention = `%@${name.replace(/_/g, '\\_')}%`
  const namesMe = new RegExp(`(^|[^a-z0-9_])@${name}(?![a-z0-9_])`, 'i')
  const [repostRows, commentMentions, postMentions, read, preferences] = await Promise.all([
    db.select({ userId: postReposts.userId, postId: postReposts.postId, at: postReposts.createdAt }).from(postReposts)
      .innerJoin(posts, eq(postReposts.postId, posts.id))
      .where(and(eq(posts.authorId, me), ne(postReposts.userId, me))).orderBy(desc(postReposts.createdAt)).limit(50),
    db.select({ id: postComments.id, userId: postComments.authorId, postId: postComments.postId, text: postComments.text, at: postComments.createdAt }).from(postComments)
      // On my own post it already counts as a comment.
      .innerJoin(posts, eq(postComments.postId, posts.id))
      .where(and(ne(postComments.authorId, me), ne(posts.authorId, me), sql`${postComments.text} like ${mention} escape '\\'`)).orderBy(desc(postComments.createdAt)).limit(50),
    db.select({ userId: posts.authorId, postId: posts.id, text: posts.text, at: posts.createdAt }).from(posts)
      .innerJoin(users, eq(posts.authorId, users.id))
      .where(and(visibleTo(me), ne(posts.authorId, me), sql`${posts.text} like ${mention} escape '\\'`)).orderBy(desc(posts.createdAt)).limit(50),
    db.select({ id: readNotes.noteId }).from(readNotes).where(eq(readNotes.userId, me)),
    getPreferences(me),
  ])
  const mentioned = []
  for (const r of commentMentions) if (namesMe.test(r.text) && (await canSeePost(me, r.postId))) mentioned.push({ id: `mention:${r.id}`, userId: r.userId, postId: r.postId, at: r.at })
  for (const r of postMentions) if (namesMe.test(r.text)) mentioned.push({ id: `mention:${r.postId}`, userId: r.userId, postId: r.postId, at: r.at })
  const [replyRows, followRows, likeRows, commentRows, visitRows, requestRows] = await Promise.all([
    db.select({ id: postComments.id, userId: postComments.authorId, postId: postComments.postId, at: postComments.createdAt }).from(postComments)
      .innerJoin(posts, eq(postComments.postId, posts.id))
      // On my own post it already counts as a comment.
      .where(and(inArray(postComments.parentId, myComments), ne(postComments.authorId, me), ne(posts.authorId, me))).orderBy(desc(postComments.createdAt)).limit(50),
    db.select({ userId: follows.followerId, at: follows.createdAt }).from(follows)
      .where(eq(follows.followeeId, me)).orderBy(desc(follows.createdAt)).limit(50),
    db.select({ userId: postLikes.userId, postId: postLikes.postId, at: postLikes.createdAt }).from(postLikes)
      .innerJoin(posts, eq(postLikes.postId, posts.id))
      .where(and(eq(posts.authorId, me), ne(postLikes.userId, me))).orderBy(desc(postLikes.createdAt)).limit(50),
    db.select({ id: postComments.id, userId: postComments.authorId, postId: postComments.postId, at: postComments.createdAt }).from(postComments)
      .innerJoin(posts, eq(postComments.postId, posts.id))
      .where(and(eq(posts.authorId, me), ne(postComments.authorId, me))).orderBy(desc(postComments.createdAt)).limit(50),
    db.select({ userId: signatureVisits.visitorId, at: signatureVisits.visitedAt }).from(signatureVisits)
      .where(eq(signatureVisits.ownerId, me)).orderBy(desc(signatureVisits.visitedAt)).limit(50),
    db.select({ userId: followRequests.requesterId }).from(followRequests)
      .where(eq(followRequests.targetId, me)).orderBy(desc(followRequests.createdAt)).limit(100),
  ])

  const off = new Set<ActivityKind>(preferences.activityOff)
  const seen = new Set(read.map((r) => r.id))
  const wanted = <T,>(kind: ActivityKind, rows: T[]) => (off.has(kind) ? [] : rows)
  const notifications = [
    ...wanted('follow', followRows).map((r) => ({ id: `follow:${r.userId}`, userId: r.userId, text: 'followed you.', link: `/signature/${r.userId}`, createdAt: r.at.getTime() })),
    ...wanted('like', likeRows).map((r) => ({ id: `like:${r.postId}:${r.userId}`, userId: r.userId, text: 'liked your post.', link: `/post/${r.postId}`, createdAt: r.at.getTime() })),
    ...wanted('comment', commentRows).map((r) => ({ id: `comment:${r.id}`, userId: r.userId, text: 'commented on your post.', link: `/post/${r.postId}`, createdAt: r.at.getTime() })),
    ...wanted('comment', replyRows).map((r) => ({ id: `reply:${r.id}`, userId: r.userId, text: 'replied to your comment.', link: `/post/${r.postId}`, createdAt: r.at.getTime() })),
    ...wanted('repost', repostRows).map((r) => ({ id: `repost:${r.postId}:${r.userId}`, userId: r.userId, text: 'reposted your post.', link: `/post/${r.postId}`, createdAt: r.at.getTime() })),
    ...wanted('mention', mentioned).map((r) => ({ id: r.id, userId: r.userId, text: 'mentioned you.', link: `/post/${r.postId}`, createdAt: r.at.getTime() })),
  ].sort((a, b) => b.createdAt - a.createdAt).slice(0, 50).map((n) => ({ ...n, read: seen.has(n.id) }))

  const hidden = await hiddenFrom(me)
  const shown = notifications.filter((n) => !hidden.has(n.userId))
  const visitors = visitRows.filter((r) => !hidden.has(r.userId)).map((r) => ({ userId: r.userId, at: r.at.getTime() }))
  const requests = requestRows.map((r) => r.userId)
  const ids = [...new Set([...shown.map((n) => n.userId), ...visitors.map((v) => v.userId), ...requests])]
  const rows = ids.length ? await db.select().from(users).where(inArray(users.id, ids)) : []
  return { notifications: shown, visitors, requests, people: rows.map(toPerson) }
}

// The people behind the Followers and Following numbers.
export async function listFollows(me: string, userId: string, kind: 'followers' | 'following') {
  if (me !== userId) {
    if (await isBlockedEitherWay(me, userId)) return null
    const [person] = await db.select({ isPrivate: users.isPrivate }).from(users).where(eq(users.id, userId)).limit(1)
    // A private Signature shows its lists only to its followers.
    if (person?.isPrivate && !(await db.select().from(follows).where(followPair(me, userId)).limit(1)).length) return null
  }
  const [match, other] = kind === 'followers' ? [follows.followeeId, follows.followerId] : [follows.followerId, follows.followeeId]
  const rows = await db.select({ user: users }).from(follows).innerJoin(users, eq(users.id, other))
    .where(and(eq(match, userId), notBlocked(me, users.id))).orderBy(desc(follows.createdAt)).limit(200)
  return rows.map((r) => toPerson(r.user))
}

// People I do not follow yet, the most followed first.
export async function suggestions(me: string) {
  const mine = db.select({ id: follows.followeeId }).from(follows).where(eq(follows.followerId, me))
  const hidden = await hiddenFrom(me)
  const rows = await db.select({ person: users, followers: count(follows.followerId) }).from(users)
    .leftJoin(follows, eq(follows.followeeId, users.id))
    .where(and(ne(users.id, me), sql`${users.id} not in ${mine}`, sql`${users.emailVerifiedAt} is not null`))
    .groupBy(users.id).orderBy(desc(count(follows.followerId)), desc(users.createdAt)).limit(40)
  return rows.filter((r) => !hidden.has(r.person.id)).slice(0, 12).map((r) => toPerson(r.person))
}
