// Follows, likes and comments.
import { randomBytes } from 'node:crypto'
import { and, asc, count, eq, inArray } from 'drizzle-orm'
import { db } from '../../../config/database.js'
import { follows, postComments, postLikes, posts, users } from '../../../db/schema.js'
import { isVerifiedAccount } from '../../../shared/security/verified.js'

export const MAX_COMMENT_LENGTH = 300

// Only public fields leave the server: never the email or phone number.
function toPerson(u: typeof users.$inferSelect) {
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
