export interface ApiPostAuthor {
  id: string
  username: string
  displayName: string
  avatarUrl: string | null
  verified?: boolean
  isPrivate?: boolean
}

import type { Post, Visibility } from '../types/models'

export interface ApiPost {
  id: string
  authorId: string
  author: ApiPostAuthor
  kind: 'text' | 'photo' | 'video'
  destination: 'snips' | 'home'
  text: string
  mediaUrl: string | null
  posterUrl: string | null
  moreMedia?: string[]
  views?: number
  videoDurationSec: number | null
  videoAspectRatio: number | null
  visibility?: Visibility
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

interface FeedReply {
  success: boolean
  posts: ApiPost[]
  nextCursor?: string
  message?: string
}

export async function fetchPostsFeed(params: { cursor?: string; limit?: number; destination?: 'home' | 'snips'; kind?: 'text' | 'photo' | 'video'; sort?: 'top' } = {}): Promise<{ posts: ApiPost[]; nextCursor?: string }> {
  const qs = new URLSearchParams()
  if (params.cursor) qs.set('cursor', params.cursor)
  if (params.limit) qs.set('limit', String(params.limit))
  if (params.destination) qs.set('destination', params.destination)
  if (params.kind) qs.set('kind', params.kind)
  if (params.sort) qs.set('sort', params.sort)
  const url = `/api/posts/feed${qs.toString() ? `?${qs}` : ''}`
  const res = await fetch(url, { credentials: 'include' })
  const data = (await res.json().catch(() => ({}))) as FeedReply
  if (!res.ok || !data.success) throw new Error(data.message ?? 'Failed to load feed')
  return { posts: data.posts, nextCursor: data.nextCursor }
}

export interface CreatePostInput {
  kind: 'text' | 'photo' | 'video'
  destination: 'home' | 'snips'
  text?: string
  mediaUrl?: string
  videoDurationSec?: number
  videoAspectRatio?: number
  visibility?: Visibility
  moreMedia?: string[]
  thumbnail?: string
}

export async function createPost(input: CreatePostInput): Promise<ApiPost> {
  const res = await fetch('/api/posts', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  const data = (await res.json().catch(() => ({}))) as { success?: boolean; post?: ApiPost; message?: string }
  if (!res.ok || !data.success || !data.post) {
    throw new Error(data.message ?? 'Could not publish post.')
  }
  return data.post
}

export async function editPost(id: string, patch: { text?: string; visibility?: Visibility }): Promise<ApiPost> {
  const res = await fetch(`/api/posts/${id}`, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) })
  const data = (await res.json().catch(() => ({}))) as { success?: boolean; post?: ApiPost; message?: string }
  if (!res.ok || !data.success || !data.post) throw new Error(data.message ?? 'Could not save the post.')
  return data.post
}

export async function removePost(id: string): Promise<void> {
  const res = await fetch(`/api/posts/${id}`, { method: 'DELETE', credentials: 'include' })
  const data = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string }
  if (!res.ok || !data.success) throw new Error(data.message ?? 'Could not delete the post.')
}

export function toPost(p: ApiPost): Post {
  return {
    id: p.id,
    authorId: p.authorId,
    kind: p.kind,
    text: p.text ?? '',
    media: p.mediaUrl ?? undefined,
    poster: p.posterUrl ?? undefined,
    destination: p.destination,
    more: p.moreMedia,
    views: p.views,
    createdAt: p.createdAt,
    likes: (p.likeCount ?? 0) - (p.likedByMe ? 1 : 0), // the screen adds mine back
    commentCount: p.commentCount,
    reposters: p.reposters,
    myRepostNote: p.myRepostNote,
    visibility: p.visibility ?? 'public',
    reposts: (p.repostCount ?? 0) - (p.repostedByMe ? 1 : 0), // the screen adds mine back
    comments: [],
  }
}

// Once per video and visit; the server counts a person only once.
const viewed = new Set<string>()
export function sendView(postId: string): void {
  if (viewed.has(postId)) return
  viewed.add(postId)
  void fetch(`/api/posts/${postId}/view`, { method: 'POST', credentials: 'include' }).catch(() => viewed.delete(postId))
}
