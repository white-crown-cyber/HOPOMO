// Follows, likes and comments.
import { randomBytes } from 'node:crypto'
import { and, asc, count, desc, eq, inArray, ne, or, sql } from 'drizzle-orm'
import { db } from '../../../config/database.js'
import { follows, postComments, postLikes, posts, signatureVisits, users } from '../../../db/schema.js'
import { isVerifiedAccount } from '../../../shared/security/verified.js'

export const MAX_COMMENT_LENGTH = 300

// Only public fields leave the server: never the email or phone number.
export function toPerson(u: typeof users.$inferSelect) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    avatarUrl: u.avatarUrl,
    bannerUrl: u.bannerUrl,
    bio: u.bio,
    location: u.location,
    verified: isVerifiedAccount(u.email, u.emailVerifiedAt),
    joinedAt: u.createdAt.getTime(),
  }
}

async function userExists(id: string) {
  const [row] = await db.select({ id: users.id }).from(users).where(eq(users.id, id)).limit(1)
  return !!row
}

async function postExists(id: string) {
  const [row] = await db.select({ id: posts.id }).from(posts).where(eq(posts.id, id)).limit(1)
  return !!row
}

export async function setFollow(me: string, target: string, on: boolean): Promise<boolean> {
  if (me === target) return false
  if (on) {
    if (!(await userExists(target))) return false
    await db.insert(follows).values({ followerId: me, followeeId: target, createdAt: new Date() }).onConflictDoNothing()
  } else {
    await db.delete(follows).where(and(eq(follows.followerId, me), eq(follows.followeeId, target)))
  }
  return true
}

export async function setLike(me: string, postId: string, on: boolean): Promise<boolean> {
  if (on) {
    if (!(await postExists(postId))) return false
    await db.insert(postLikes).values({ postId, userId: me, createdAt: new Date() }).onConflictDoNothing()
  } else {
    await db.delete(postLikes).where(and(eq(postLikes.postId, postId), eq(postLikes.userId, me)))
  }
  return true
}

export async function listComments(postId: string) {
  const rows = await db
    .select({ comment: postComments, author: users })
    .from(postComments)
    .innerJoin(users, eq(postComments.authorId, users.id))
    .where(eq(postComments.postId, postId))
    .orderBy(asc(postComments.createdAt))
    .limit(200)
  return rows.map((r) => ({
    id: r.comment.id,
    authorId: r.comment.authorId,
    author: toPerson(r.author),
    text: r.comment.text,
    createdAt: r.comment.createdAt.getTime(),
  }))
}

export async function addComment(me: string, postId: string, raw: unknown) {
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (!text || text.length > MAX_COMMENT_LENGTH || !(await postExists(postId))) return null
  const row = { id: randomBytes(16).toString('hex'), postId, authorId: me, text, createdAt: new Date() }
  await db.insert(postComments).values(row)
  return { id: row.id, authorId: me, text, createdAt: row.createdAt.getTime() }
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
  const [mine, theirs, [self]] = await Promise.all([
    db.select({ id: follows.followeeId }).from(follows).where(eq(follows.followerId, me)),
    db.select({ id: follows.followerId }).from(follows).where(eq(follows.followeeId, me)),
    db.select().from(users).where(eq(users.id, me)).limit(1),
  ])
  const following = mine.map((r) => r.id)
  const followers = new Set(theirs.map((r) => r.id))
  const ids = [...new Set([...following, ...followers])]
  const rows = ids.length ? await db.select().from(users).where(inArray(users.id, ids)) : []
  return {
    following,
    followerCount: followers.size,
    joinedAt: self?.createdAt.getTime() ?? null,
    people: rows.map((u) => ({ ...toPerson(u), followsMe: followers.has(u.id) })),
  }
}

export async function getPerson(me: string, id: string) {
  const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1)
  if (!row) return null
  const [counts, relation] = await Promise.all([
    followCounts(id),
    db.select().from(follows).where(inArray(follows.followerId, [me, id])),
  ])
  return {
    ...toPerson(row),
    ...counts,
    followsMe: relation.some((r) => r.followerId === id && r.followeeId === me),
    followedByMe: relation.some((r) => r.followerId === me && r.followeeId === id),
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
      // Unfinished sign-ups stay hidden.
      sql`${users.emailVerifiedAt} is not null`,
      or(sql`lower(${users.username}) like ${like} escape '\\'`, sql`lower(${users.displayName}) like ${like} escape '\\'`),
    ))
    .limit(20)
  return rows.map(toPerson)
}

export async function recordVisit(me: string, ownerId: string): Promise<boolean> {
  if (me === ownerId || !(await userExists(ownerId))) return false
  const visitedAt = new Date()
  await db.insert(signatureVisits).values({ ownerId, visitorId: me, visitedAt })
    .onConflictDoUpdate({ target: [signatureVisits.ownerId, signatureVisits.visitorId], set: { visitedAt } })
  return true
}

// Follows, likes and comments by other people, and who visited. Always only my own.
export async function getActivity(me: string) {
  const [followRows, likeRows, commentRows, visitRows] = await Promise.all([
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
  ])

  const notifications = [
    ...followRows.map((r) => ({ id: `follow:${r.userId}`, userId: r.userId, text: 'followed you.', link: `/signature/${r.userId}`, createdAt: r.at.getTime() })),
    ...likeRows.map((r) => ({ id: `like:${r.postId}:${r.userId}`, userId: r.userId, text: 'liked your post.', link: `/post/${r.postId}`, createdAt: r.at.getTime() })),
    ...commentRows.map((r) => ({ id: `comment:${r.id}`, userId: r.userId, text: 'commented on your post.', link: `/post/${r.postId}`, createdAt: r.at.getTime() })),
  ].sort((a, b) => b.createdAt - a.createdAt).slice(0, 50)

  const visitors = visitRows.map((r) => ({ userId: r.userId, at: r.at.getTime() }))
  const ids = [...new Set([...notifications, ...visitors].map((x) => x.userId))]
  const rows = ids.length ? await db.select().from(users).where(inArray(users.id, ids)) : []
  return { notifications, visitors, people: rows.map(toPerson) }
}

// The people behind the Followers and Following numbers.
export async function listFollows(userId: string, kind: 'followers' | 'following') {
  const [match, other] = kind === 'followers' ? [follows.followeeId, follows.followerId] : [follows.followerId, follows.followeeId]
  const rows = await db.select({ user: users }).from(follows).innerJoin(users, eq(users.id, other))
    .where(eq(match, userId)).orderBy(desc(follows.createdAt)).limit(200)
  return rows.map((r) => toPerson(r.user))
}
