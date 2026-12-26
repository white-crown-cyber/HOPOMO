// Takes what the server sends and puts it where the screens read from.
import { useApp } from '../store/appStore'
import { usePostCache } from '../store/postCache'
import { toPerson, toUser, useRemoteAuthors } from '../store/remoteAuthors'
import type { Post } from '../types/models'
import { toPost, type ApiPost } from './postsApi'
import { fetchPerson } from './socialApi'

function markListed(list: 'liked' | 'followed', entries: [string, boolean][]) {
  useApp.setState((s) => {
    const next = new Set(s[list])
    for (const [id, on] of entries) if (on) next.add(id); else next.delete(id)
    return { [list]: [...next] }
  })
}

export function absorbPosts(list: ApiPost[]): Post[] {
  const posts = list.map(toPost)
  useRemoteAuthors.getState().setMany(list.map((p) => toUser(p.author)))
  usePostCache.getState().putPosts(posts)
  markListed('liked', list.map((p) => [p.id, !!p.likedByMe]))
  return posts
}

export async function loadPerson(id: string) {
  const person = await fetchPerson(id)
  useRemoteAuthors.getState().setProfile(toPerson(person))
  markListed('followed', [[id, !!person.followedByMe]])
  useApp.setState((s) => ({ requested: person.requestedByMe ? [...new Set([...s.requested, id])] : s.requested.filter((x) => x !== id) }))
}

async function getPosts(url: string): Promise<{ posts?: ApiPost[]; post?: ApiPost }> {
  const res = await fetch(url, { credentials: 'include' })
  if (!res.ok) throw new Error('Could not load posts')
  return res.json()
}

export const loadUserPosts = async (userId: string) => { absorbPosts((await getPosts(`/api/posts/user/${userId}?limit=50`)).posts ?? []) }
export const loadPost = async (postId: string) => { const r = await getPosts(`/api/posts/${postId}`); if (r.post) absorbPosts([r.post]) }
