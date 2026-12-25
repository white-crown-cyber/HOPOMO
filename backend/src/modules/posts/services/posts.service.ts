import { randomBytes } from 'node:crypto'
import { db } from '../../../config/database.js'
import { posts, users } from '../../../db/schema.js'
import { isVerifiedAccount } from '../../../shared/security/verified.js'
import { eq, desc, and, lt } from 'drizzle-orm'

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
}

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
  videoDurationSec: number | null
  videoAspectRatio: number | null
  createdAt: number
  updatedAt: number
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

  if (input.text.length > MAX_TEXT_LENGTH) {
    return `Post text exceeds ${MAX_TEXT_LENGTH} characters`
  }

  if (input.kind === 'photo' && !input.mediaUrl) {
    return 'Photo posts require a media URL'
  }

  if (input.kind === 'video' && !input.mediaUrl) {
    return 'Video posts require a media URL'
  }

  // Reject temporary blob: URLs — permanent media storage is not yet configured.
  if (input.mediaUrl && input.mediaUrl.startsWith('blob:')) {
    return 'Media publishing is not available until permanent storage is configured'
  }
  if (input.posterUrl && input.posterUrl.startsWith('blob:')) {
    return 'Media publishing is not available until permanent storage is configured'
  }

  if (input.kind === 'video' && input.videoDurationSec !== undefined) {
    if (input.videoDurationSec < 0) {
      return 'Video duration must be positive'
    }
    // Snips: max 20 minutes (1200 seconds)
    if (input.destination === 'snips' && input.videoDurationSec > 1200) {
      return 'Snips videos cannot exceed 20 minutes (1200 seconds)'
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
    avatarUrl: user.avatarUrl,
    verified: isVerifiedAccount(user.email, user.emailVerifiedAt),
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
    videoDurationSec: row.videoDurationSec ?? null,
    videoAspectRatio: row.videoAspectRatio ?? null,
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
  }
}

export async function createPost(input: CreatePostInput): Promise<PostResult> {
  const validationError = validatePostInput(input)
  if (validationError) {
    return { success: false, message: validationError }
  }

  const now = new Date()
  const id = generateId()

  try {
    await db.insert(posts).values({
      id,
      authorId: input.authorId,
      kind: input.kind,
      destination: input.destination,
      text: input.text,
      mediaUrl: input.mediaUrl ?? null,
      posterUrl: input.posterUrl ?? null,
      videoDurationSec: input.videoDurationSec ?? null,
      videoAspectRatio: input.videoAspectRatio ?? null,
      createdAt: now,
      updatedAt: now,
    })

    const [created] = await db
      .select({ post: posts, author: users })
      .from(posts)
      .innerJoin(users, eq(posts.authorId, users.id))
      .where(eq(posts.id, id))
      .limit(1)

    return { success: true, post: toPostRecord(created.post, toAuthor(created.author)) }
  } catch (error) {
    console.error('Create post failed:', error)
    return { success: false, message: 'Unable to create post' }
  }
}

export async function getPostById(postId: string): Promise<PostResult> {
  try {
    const [row] = await db
      .select({ post: posts, author: users })
      .from(posts)
      .innerJoin(users, eq(posts.authorId, users.id))
      .where(eq(posts.id, postId))
      .limit(1)

    if (!row) {
      return { success: false, message: 'Post not found' }
    }

    return { success: true, post: toPostRecord(row.post, toAuthor(row.author)) }
  } catch (error) {
    console.error('Get post failed:', error)
    return { success: false, message: 'Unable to retrieve post' }
  }
}

export async function getPostsFeed({
  cursor,
  limit = POSTS_PER_PAGE,
  kind,
  destination,
}: {
  cursor?: string
  limit?: number
  kind?: PostKind
  destination?: 'snips' | 'home'
} = {}): Promise<PostsListResult> {
  try {
    const conditions = []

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
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(posts.createdAt))
      .limit(limit + 1)

    const hasMore = results.length > limit
    const postsToReturn = hasMore ? results.slice(0, limit) : results
    const nextCursor = hasMore ? postsToReturn[postsToReturn.length - 1].post.createdAt.toISOString() : undefined

    return {
      success: true,
      posts: postsToReturn.map((r) => toPostRecord(r.post, toAuthor(r.author))),
      nextCursor,
    }
  } catch (error) {
    console.error('Get posts feed failed:', error)
    return { success: false, posts: [], message: 'Unable to retrieve posts' }
  }
}

export async function getUserPosts(
  userId: string,
  { cursor, limit = POSTS_PER_PAGE }: { cursor?: string; limit?: number } = {}
): Promise<PostsListResult> {
  try {
    const conditions = [eq(posts.authorId, userId)]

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
      posts: postsToReturn.map((r) => toPostRecord(r.post, toAuthor(r.author))),
      nextCursor,
    }
  } catch (error) {
    console.error('Get user posts failed:', error)
    return { success: false, posts: [], message: 'Unable to retrieve posts' }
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

    return { success: true }
  } catch (error) {
    console.error('Delete post failed:', error)
    return { success: false, message: 'Unable to delete post' }
  }
}