import { pictureUrl } from '../../../shared/pictures.js'
import { randomBytes } from 'node:crypto'
import { db } from '../../../config/database.js'
import { follows, postComments, postLikes, postReposts, postSaves, posts, postViews, users } from '../../../db/schema.js'
import { canSeePost } from './visibility.js'
import { isVerifiedAccount } from '../../../shared/security/verified.js'
import { eq, desc, and, lt, inArray, count } from 'drizzle-orm'
import { checkUpload, deleteMediaFile, deliveryUrls, isOwnedMediaUrl, MAX_VIDEO_SECONDS } from '../../media/services/storage.service.js'

import { score, type Signals } from './ranking.js'
import { isVisibility, notHidden, visibleTo, type Visibility } from './visibility.js'
import { posted } from '../../push/events.js'

type PostKind = 'text' | 'photo' | 'video'

export interface CreatePostInput {
  authorId: string
  kind: PostKind
  destination: 'snips' | 'home'
  text: string
  mediaUrl?: string
  posterUrl?: string
  videoDurationSec?: number
  videoAspectRatio?: number
  visibility?: Visibility
  moreMedia?: string[] // further photos of a photo post
  thumbnail?: string // a photo chosen as the video's preview
}

export const MAX_PHOTOS = 10

export interface PostResult {
  success: boolean
  post?: Post
  message?: string
}

export interface PostsListResult {
  success: boolean
  posts: Post[]
  nextCursor?: string
  message?: string
}

export interface PostAuthor {
  id: string
  username: string
  displayName: string
  avatarUrl: string | null
  verified: boolean
  isPrivate?: boolean
}

export interface Post {
  id: string
  authorId: string
  author: PostAuthor
  kind: PostKind
  destination: 'snips' | 'home'
  text: string
  mediaUrl: string | null
  posterUrl: string | null
  moreMedia?: string[]
  views?: number
  videoDurationSec: number | null
  videoAspectRatio: number | null
  visibility: Visibility
  createdAt: number
  updatedAt: number
  likeCount?: number
  likedByMe?: boolean
  commentCount?: number
  repostCount?: number
  repostedByMe?: boolean
  savedByMe?: boolean
  myRepostNote?: string
  reposters?: { id: string; name: string; note: string }[]
}

const POSTS_PER_PAGE = 20
const MAX_TEXT_LENGTH = 5000
const VALID_KINDS: PostKind[] = ['text', 'photo', 'video']

/**
 * Post kinds that are visible in a given destination feed.
 * Snips is a video-only feed (see SnipsPage / ProfilePage and snips/README.md),
 * so text and photo posts are not feedable there.
 */
export function getAllowedKinds(destination: 'snips' | 'home'): PostKind[] {
  return destination === 'snips' ? ['video'] : ['text', 'photo', 'video']
}

function generateId(): string {
  return randomBytes(16).toString('hex')
}

function validatePostInput(input: CreatePostInput): string | null {
  if (!VALID_KINDS.includes(input.kind)) {
    return 'Invalid post type'
  }

  if (input.destination !== 'snips' && input.destination !== 'home') {
    return 'Invalid destination'
  }

  // A post must be able to appear in its selected destination feed.
  // Snips only shows videos; everything else must go to Home.
  if (!getAllowedKinds(input.destination).includes(input.kind)) {
    return input.destination === 'snips'
      ? 'Only videos can be posted to Snips. Text and photo posts must go to Home.'
      : 'This kind of post cannot be posted to that destination'
  }

  if (input.visibility !== undefined && !isVisibility(input.visibility)) {
    return 'Invalid privacy choice'
  }

  if (input.text.length > MAX_TEXT_LENGTH) {
    return `Post text exceeds ${MAX_TEXT_LENGTH} characters`
  }

  if (input.kind === 'photo' && !input.mediaUrl) {
    return 'Photo posts require a photo'
  }

  if (input.kind === 'video' && !input.mediaUrl) {
    return 'Video posts require a video'
  }

  // Only files this account uploaded to our storage can be posted.
  if (input.kind !== 'text' && !isOwnedMediaUrl(input.mediaUrl!, input.authorId, input.kind)) {
    return 'That file could not be verified. Please choose it again.'
  }

  if (input.moreMedia?.length) {
    if (input.kind !== 'photo' || input.moreMedia.length >= MAX_PHOTOS) return `A post can have up to ${MAX_PHOTOS} photos`
    if (!input.moreMedia.every((url) => isOwnedMediaUrl(url, input.authorId, 'photo'))) return 'That file could not be verified. Please choose it again.'
  }
  if (input.thumbnail && (input.kind !== 'video' || !isOwnedMediaUrl(input.thumbnail, input.authorId, 'photo'))) {
    return 'That thumbnail could not be verified. Please choose it again.'
  }

  if (input.kind === 'video' && input.videoDurationSec !== undefined) {
    if (input.videoDurationSec < 0) {
      return 'Video duration must be positive'
    }
    if (input.videoDurationSec > MAX_VIDEO_SECONDS) {
      return `Videos cannot be longer than ${MAX_VIDEO_SECONDS} seconds`
    }
  }

  if (input.kind === 'video' && input.videoAspectRatio !== undefined) {
    if (input.videoAspectRatio <= 0) {
      return 'Video aspect ratio must be positive'
    }
  }

  return null
}

// Only public fields leave the server; the badge is decided here.
function toAuthor(user: typeof users.$inferSelect): PostAuthor {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: pictureUrl(user.id, user.avatarUrl, user.updatedAt, 'avatar'),
    verified: isVerifiedAccount(user.email, user.emailVerifiedAt),
    isPrivate: !!user.isPrivate,
  }
}

function toPostRecord(row: typeof posts.$inferSelect, author: PostAuthor): Post {
  return {
    id: row.id,
    authorId: row.authorId,
    author: author,
    kind: row.kind,
    destination: row.destination,
    text: row.text,
    mediaUrl: row.mediaUrl ?? null,
    posterUrl: row.posterUrl ?? null,
    moreMedia: row.moreMedia ? (JSON.parse(row.moreMedia) as string[]) : undefined,
    videoDurationSec: row.videoDurationSec ?? null,
    videoAspectRatio: row.videoAspectRatio ?? null,
    visibility: row.visibility,
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
  }
}

// The people who are Bonded with the viewer: they follow each other.
async function bondedWith(viewerId: string): Promise<string[]> {
  const [mine, theirs] = await Promise.all([
    db.select({ id: follows.followeeId }).from(follows).where(eq(follows.followerId, viewerId)),
    db.select({ id: follows.followerId }).from(follows).where(eq(follows.followeeId, viewerId)),
  ])
  const back = new Set(theirs.map((r) => r.id))
  return mine.map((r) => r.id).filter((id) => back.has(id))
}

// Adds like and comment numbers, as seen by the person asking.
async function withStats(list: Post[], viewerId?: string): Promise<Post[]> {
  if (!viewerId || list.length === 0) return list
  const ids = list.map((p) => p.id)
  const bonded = await bondedWith(viewerId)
  const views = await db.select({ id: postViews.postId, n: count() }).from(postViews).where(inArray(postViews.postId, ids)).groupBy(postViews.postId)
  const viewMap = new Map(views.map((r) => [r.id, r.n]))
  const [likes, mine, comments, saved, reposts, myReposts, bondedReposts] = await Promise.all([
    db.select({ id: postLikes.postId, n: count() }).from(postLikes).where(inArray(postLikes.postId, ids)).groupBy(postLikes.postId),
    db.select({ id: postLikes.postId }).from(postLikes).where(and(eq(postLikes.userId, viewerId), inArray(postLikes.postId, ids))),
    db.select({ id: postComments.postId, n: count() }).from(postComments).where(inArray(postComments.postId, ids)).groupBy(postComments.postId),
    db.select({ id: postSaves.postId }).from(postSaves).where(and(eq(postSaves.userId, viewerId), inArray(postSaves.postId, ids))),
    db.select({ id: postReposts.postId, n: count() }).from(postReposts).where(inArray(postReposts.postId, ids)).groupBy(postReposts.postId),
    db.select({ id: postReposts.postId, note: postReposts.note }).from(postReposts).where(and(eq(postReposts.userId, viewerId), inArray(postReposts.postId, ids))),
    // Who reposted is shown only to people Bonded with them.
    bonded.length
      ? db.select({ id: postReposts.postId, userId: users.id, name: users.displayName, note: postReposts.note }).from(postReposts)
        .innerJoin(users, eq(postReposts.userId, users.id))
        .where(and(inArray(postReposts.postId, ids), inArray(postReposts.userId, bonded))).orderBy(desc(postReposts.createdAt))
      : Promise.resolve([] as { id: string; userId: string; name: string; note: string | null }[]),
  ])
  const likeMap = new Map(likes.map((r) => [r.id, r.n]))
  const liked = new Set(mine.map((r) => r.id))
  const commentMap = new Map(comments.map((r) => [r.id, r.n]))
  const savedSet = new Set(saved.map((r) => r.id))
  const repostMap = new Map(reposts.map((r) => [r.id, r.n]))
  const reposted = new Map(myReposts.map((r) => [r.id, r.note ?? '']))
  const by = (postId: string) => bondedReposts.filter((r) => r.id === postId).map((r) => ({ id: r.userId, name: r.name, note: r.note ?? '' }))
  return list.map((p) => ({ ...p, views: viewMap.get(p.id) ?? 0, savedByMe: savedSet.has(p.id), repostCount: repostMap.get(p.id) ?? 0, repostedByMe: reposted.has(p.id), myRepostNote: reposted.get(p.id), reposters: by(p.id), likeCount: likeMap.get(p.id) ?? 0, likedByMe: liked.has(p.id), commentCount: commentMap.get(p.id) ?? 0 }))
}

export async function createPost(input: CreatePostInput): Promise<PostResult> {
  const validationError = validatePostInput(input)
  if (validationError) {
    return { success: false, message: validationError }
  }

  let seconds: number | null = null
  if (input.kind !== 'text') {
    const check = await checkUpload(input.mediaUrl!, input.kind)
    if (!check.ok) return { success: false, message: check.message }
    seconds = check.seconds ?? null
  }

  for (const url of [...(input.moreMedia ?? []), ...(input.thumbnail ? [input.thumbnail] : [])]) {
    const check = await checkUpload(url, 'photo')
    if (!check.ok) return { success: false, message: check.message }
  }
  const moreMedia = input.moreMedia?.length ? JSON.stringify(input.moreMedia.map((url) => deliveryUrls(url, 'photo').mediaUrl)) : null

  const now = new Date()
  const id = generateId()
  // The poster is always made from the uploaded file, never taken from the request.
  const media = input.kind === 'text'
    ? { mediaUrl: null, posterUrl: null }
    : deliveryUrls(input.mediaUrl!, input.kind)

  try {
    await db.insert(posts).values({
      id,
      authorId: input.authorId,
      kind: input.kind,
      destination: input.destination,
      text: input.text,
      mediaUrl: media.mediaUrl,
      posterUrl: input.thumbnail ? deliveryUrls(input.thumbnail, 'photo').mediaUrl : media.posterUrl,
      moreMedia,
      videoDurationSec: input.kind === 'video' ? seconds : null,
      videoAspectRatio: input.videoAspectRatio ?? null,
      visibility: input.visibility ?? 'public',
      createdAt: now,
      updatedAt: now,
    })

    const [created] = await db
      .select({ post: posts, author: users })
      .from(posts)
      .innerJoin(users, eq(posts.authorId, users.id))
      .where(eq(posts.id, id))
      .limit(1)

    posted(input.authorId, id, input.text)
    return { success: true, post: toPostRecord(created.post, toAuthor(created.author)) }
  } catch (error) {
    console.error('Create post failed:', error)
    return { success: false, message: 'Unable to create post' }
  }
}

export async function getPostById(postId: string, viewerId?: string): Promise<PostResult> {
  try {
    const [row] = await db
      .select({ post: posts, author: users })
      .from(posts)
      .innerJoin(users, eq(posts.authorId, users.id))
      .where(and(eq(posts.id, postId), visibleTo(viewerId ?? '')))
      .limit(1)

    if (!row) {
      return { success: false, message: 'Post not found' }
    }

    const [post] = await withStats([toPostRecord(row.post, toAuthor(row.author))], viewerId)
    return { success: true, post }
  } catch (error) {
    console.error('Get post failed:', error)
    return { success: false, message: 'Unable to retrieve post' }
  }
}

// The posts I saved or reposted, newest choice first. Ones I may no longer see are left out.
export async function getMarkedPosts(userId: string, list: 'saves' | 'reposts'): Promise<Post[]> {
  const table = list === 'saves' ? postSaves : postReposts
  const rows = await db
    .select({ post: posts, author: users })
    .from(table)
    .innerJoin(posts, eq(table.postId, posts.id))
    .innerJoin(users, eq(posts.authorId, users.id))
    .where(and(eq(table.userId, userId), visibleTo(userId)))
    .orderBy(desc(table.createdAt))
    .limit(100)
  return withStats(rows.map((r) => toPostRecord(r.post, toAuthor(r.author))), userId)
}

// Only the newest posts are ranked; older ones follow in order of time.
const RANK_WINDOW = 300

// For You. The cursor remembers when reading started, so new posts do not push the pages around.
export async function getRankedFeed({ cursor, limit = POSTS_PER_PAGE, destination, viewerId }: {
  cursor?: string
  limit?: number
  destination?: 'snips' | 'home'
  viewerId: string
}): Promise<PostsListResult> {
  const match = cursor?.match(/^top:(\d+):(\d+)$/)
  // A plain date means the ranked part is finished.
  if (cursor && !match) return getPostsFeed({ cursor, limit, destination, viewerId })
  try {
    const offset = match ? Number(match[1]) : 0
    const anchor = match ? Number(match[2]) : Date.now()
    const conditions = [visibleTo(viewerId), notHidden(viewerId), lt(posts.createdAt, new Date(anchor + 1))]
    if (destination) conditions.push(eq(posts.destination, destination))
    const rows = await db.select({ post: posts, author: users }).from(posts)
      .innerJoin(users, eq(posts.authorId, users.id))
      .where(and(...conditions)).orderBy(desc(posts.createdAt)).limit(RANK_WINDOW + 1)
    const older = rows.length > RANK_WINDOW
    const candidates = rows.slice(0, RANK_WINDOW)
    const ids = candidates.map((r) => r.post.id)

    const tally = async (table: typeof postLikes | typeof postComments | typeof postReposts) => new Map(ids.length
      ? (await db.select({ id: table.postId, n: count() }).from(table).where(inArray(table.postId, ids)).groupBy(table.postId)).map((r) => [r.id, r.n])
      : [])
    const [likes, comments, reposts, mine, bonded] = await Promise.all([
      tally(postLikes), tally(postComments), tally(postReposts),
      db.select({ id: follows.followeeId }).from(follows).where(eq(follows.followerId, viewerId)),
      bondedWith(viewerId),
    ])
    const following = new Set(mine.map((r) => r.id))
    const close = new Set(bonded)
    const closeness = (authorId: string): Signals['closeness'] =>
      authorId === viewerId ? 'own' : close.has(authorId) ? 'bonded' : following.has(authorId) ? 'following' : 'other'

    const ranked = candidates.map((r) => ({
      row: r,
      score: score({ createdAt: r.post.createdAt.getTime(), likes: likes.get(r.post.id) ?? 0, comments: comments.get(r.post.id) ?? 0, reposts: reposts.get(r.post.id) ?? 0, closeness: closeness(r.post.authorId) }, anchor),
    })).sort((a, b) => b.score - a.score)

    const end = offset + limit
    const page = ranked.slice(offset, end).map(({ row }) => toPostRecord(row.post, toAuthor(row.author)))
    const nextCursor = end < ranked.length ? `top:${end}:${anchor}`
      : older ? candidates[candidates.length - 1].post.createdAt.toISOString()
        : undefined
    return { success: true, posts: await withStats(page, viewerId), nextCursor }
  } catch (error) {
    console.error('Get ranked feed failed:', error)
    return { success: false, posts: [], message: 'Unable to retrieve feed' }
  }
}

export async function getPostsFeed({
  cursor,
  limit = POSTS_PER_PAGE,
  kind,
  destination,
  viewerId,
}: {
  cursor?: string
  limit?: number
  kind?: PostKind
  destination?: 'snips' | 'home'
  viewerId?: string
} = {}): Promise<PostsListResult> {
  try {
    const conditions = [visibleTo(viewerId ?? ''), notHidden(viewerId ?? '')]

    if (cursor) {
      const cursorDate = new Date(cursor)
      if (!isNaN(cursorDate.getTime())) {
        conditions.push(lt(posts.createdAt, cursorDate))
      }
    }

    if (kind) {
      conditions.push(eq(posts.kind, kind))
    }

    if (destination) {
      conditions.push(eq(posts.destination, destination))
    }

    const results = await db
      .select({ post: posts, author: users })
      .from(posts)
      .innerJoin(users, eq(posts.authorId, users.id))
      .where(and(...conditions))
      .orderBy(desc(posts.createdAt))
      .limit(limit + 1)

    const hasMore = results.length > limit
    const postsToReturn = hasMore ? results.slice(0, limit) : results
    const nextCursor = hasMore ? postsToReturn[postsToReturn.length - 1].post.createdAt.toISOString() : undefined

    return {
      success: true,
      posts: await withStats(postsToReturn.map((r) => toPostRecord(r.post, toAuthor(r.author))), viewerId),
      nextCursor,
    }
  } catch (error) {
    console.error('Get posts feed failed:', error)
    return { success: false, posts: [], message: 'Unable to retrieve posts' }
  }
}

export async function getUserPosts(
  userId: string,
  { cursor, limit = POSTS_PER_PAGE, viewerId }: { cursor?: string; limit?: number; viewerId?: string } = {}
): Promise<PostsListResult> {
  try {
    const conditions = [eq(posts.authorId, userId), visibleTo(viewerId ?? '')]

    if (cursor) {
      const cursorDate = new Date(cursor)
      if (!isNaN(cursorDate.getTime())) {
        conditions.push(lt(posts.createdAt, cursorDate))
      }
    }

    const results = await db
      .select({ post: posts, author: users })
      .from(posts)
      .innerJoin(users, eq(posts.authorId, users.id))
      .where(and(...conditions))
      .orderBy(desc(posts.createdAt))
      .limit(limit + 1)

    const hasMore = results.length > limit
    const postsToReturn = hasMore ? results.slice(0, limit) : results
    const nextCursor = hasMore ? postsToReturn[postsToReturn.length - 1].post.createdAt.toISOString() : undefined

    return {
      success: true,
      posts: await withStats(postsToReturn.map((r) => toPostRecord(r.post, toAuthor(r.author))), viewerId),
      nextCursor,
    }
  } catch (error) {
    console.error('Get user posts failed:', error)
    return { success: false, posts: [], message: 'Unable to retrieve posts' }
  }
}

// The words and who can see them. The photo or video itself stays as it was.
export async function updatePost(postId: string, userId: string, patch: { text?: unknown; visibility?: unknown }): Promise<PostResult> {
  try {
    const [post] = await db.select().from(posts).where(eq(posts.id, postId)).limit(1)
    if (!post) return { success: false, message: 'Post not found' }
    if (post.authorId !== userId) return { success: false, message: 'Not authorized to edit this post' }

    const changes: Partial<typeof posts.$inferInsert> = {}
    if (patch.text !== undefined) {
      if (typeof patch.text !== 'string' || patch.text.length > MAX_TEXT_LENGTH) return { success: false, message: `Post text exceeds ${MAX_TEXT_LENGTH} characters` }
      if (post.kind === 'text' && !patch.text.trim()) return { success: false, message: 'Post text cannot be empty' }
      changes.text = patch.text.trim()
    }
    if (patch.visibility !== undefined) {
      if (!isVisibility(patch.visibility)) return { success: false, message: 'Invalid privacy choice' }
      changes.visibility = patch.visibility
    }
    await db.update(posts).set({ ...changes, updatedAt: new Date() }).where(eq(posts.id, postId))
    return getPostById(postId, userId)
  } catch (error) {
    console.error('Update post failed:', error)
    return { success: false, message: 'Unable to save post' }
  }
}

export async function deletePost(postId: string, userId: string): Promise<PostResult> {
  try {
    const [post] = await db
      .select()
      .from(posts)
      .where(eq(posts.id, postId))
      .limit(1)

    if (!post) {
      return { success: false, message: 'Post not found' }
    }

    if (post.authorId !== userId) {
      return { success: false, message: 'Not authorized to delete this post' }
    }

    await db.delete(posts).where(eq(posts.id, postId))

    // The file goes too, unless another post still shows it.
    if (post.mediaUrl) {
      const [still] = await db.select({ id: posts.id }).from(posts).where(eq(posts.mediaUrl, post.mediaUrl)).limit(1)
      if (!still) void deleteMediaFile(post.mediaUrl)
    }
    // Further photos, and a chosen thumbnail (a picture, unlike the preview made from the video).
    const extra: string[] = post.moreMedia ? JSON.parse(post.moreMedia) : []
    if (post.kind === 'video' && post.posterUrl?.includes('/image/')) extra.push(post.posterUrl)
    for (const url of extra) void deleteMediaFile(url)
    await db.delete(postViews).where(eq(postViews.postId, postId))

    return { success: true }
  } catch (error) {
    console.error('Delete post failed:', error)
    return { success: false, message: 'Unable to delete post' }
  }
}

// Counted once per person, and not for your own video.
export async function addView(me: string, postId: string): Promise<boolean> {
  if (!(await canSeePost(me, postId))) return false
  const [post] = await db.select({ authorId: posts.authorId, kind: posts.kind }).from(posts).where(eq(posts.id, postId)).limit(1)
  if (post?.kind === 'video' && post.authorId !== me) await db.insert(postViews).values({ postId, userId: me }).onConflictDoNothing()
  return true
}
