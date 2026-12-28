// Stories on the server.
import type { ApiPerson } from './socialApi'

export interface Story {
  id: string
  kind: 'photo' | 'video'
  mediaUrl: string
  posterUrl?: string
  audience: 'followers' | 'bonded'
  createdAt: number
  seen: boolean
  viewers?: ApiPerson[] // only on my own
}
export interface StoryGroup { person: ApiPerson; items: Story[] }

async function call<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(`/api/stories${url}`, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string }
  if (!res.ok || !data.success) throw new Error(data.message ?? 'Something went wrong. Please try again.')
  return data as T
}

export const fetchStories = () => call<{ groups: StoryGroup[] }>('').then((r) => r.groups)
export const addStory = (kind: Story['kind'], mediaUrl: string, audience: Story['audience']) => call('', 'POST', { kind, mediaUrl, audience })
export const markStorySeen = (id: string) => call(`/${id}/view`, 'POST')
export const removeStory = (id: string) => call(`/${id}`, 'DELETE')
