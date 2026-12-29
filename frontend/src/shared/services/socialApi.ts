// Follows, likes and comments on the server.
import type { Notification, Visit } from '../types/models'

export interface ApiPerson {
  id: string
  username: string
  displayName: string
  avatarUrl: string | null
  bannerUrl: string | null
  bio: string | null
  location: string | null
  verified: boolean
  joinedAt: number
  followers?: number
  following?: number
  followsMe?: boolean
  followedByMe?: boolean
  requestedByMe?: boolean
  blockedByMe?: boolean
  isPrivate?: boolean
}

export interface ApiComment {
  id: string
  authorId: string
  author?: ApiPerson
  text: string
  parentId?: string
  likes?: number
  likedByMe?: boolean
  createdAt: number
}

async function call<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(`/api/social${url}`, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string }
  if (!res.ok || !data.success) throw new Error(data.message ?? 'Something went wrong. Please try again.')
  return data as T
}

export const fetchCircle = () =>
  call<{ following: string[]; followerCount: number; requested: string[]; isPrivate: boolean; joinedAt: number | null; people: ApiPerson[] }>('/me')
export const fetchPerson = (id: string) => call<{ person: ApiPerson }>(`/users/${id}`).then((r) => r.person)
export const saveFollow = (id: string, on: boolean) => call<{ state: 'following' | 'requested' | 'none' }>(`/follow/${id}`, on ? 'PUT' : 'DELETE')
export const answerFollowRequest = (id: string, accept: boolean) => call(`/requests/${id}`, accept ? 'PUT' : 'DELETE')
export const removeFollower = (id: string) => call(`/followers/${id}`, 'DELETE')
export const savePrivate = (on: boolean) => call('/private', 'PUT', { private: on })
export const saveLike = (id: string, on: boolean) => call(`/like/${id}`, on ? 'PUT' : 'DELETE')
export const fetchComments = (postId: string, after?: string) => call<{ comments: ApiComment[]; next?: string }>(`/comments/${postId}${after ? `?after=${after}` : ''}`)
export const saveCommentLike = (id: string, on: boolean) => call(`/comment-like/${id}`, on ? 'PUT' : 'DELETE')
export const sendComment = (postId: string, text: string, parentId?: string) =>
  call<{ comment: ApiComment }>(`/comments/${postId}`, 'POST', { text, parentId }).then((r) => r.comment)
export const searchPeople = (query: string) => call<{ people: ApiPerson[] }>(`/search?q=${encodeURIComponent(query)}`).then((r) => r.people)
export const saveVisit = (userId: string) => call(`/visits/${userId}`, 'POST')
export const saveSave = (postId: string, on: boolean) => call(`/save/${postId}`, on ? 'PUT' : 'DELETE')
export const saveRepost = (postId: string, on: boolean, note?: string) => call(`/repost/${postId}`, on ? 'PUT' : 'DELETE', note === undefined ? undefined : { note })
export const fetchActivity = () =>
  call<{ notifications: Omit<Notification, 'read'>[]; visitors: Visit[]; requests: string[]; people: ApiPerson[] }>('/activity')
export const fetchFollows = (userId: string, kind: 'followers' | 'following') =>
  call<{ people: ApiPerson[] }>(`/users/${userId}/${kind}`).then((r) => r.people)
