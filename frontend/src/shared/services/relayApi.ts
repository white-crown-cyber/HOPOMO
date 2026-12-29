// Messages on the server.
import type { Conversation, Message } from '../types/models'
import type { ApiPerson } from './socialApi'

async function call<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/relay${url}`, body === undefined
    ? { credentials: 'include' }
    : { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = (await res.json().catch(() => ({}))) as { success?: boolean; message?: unknown }
  if (!res.ok || !data.success) throw new Error(typeof data.message === 'string' ? data.message : 'Message could not be sent.')
  return data as T
}

export const fetchChats = () => call<{ chats: Conversation[]; people: ApiPerson[] }>('')
export interface Attachment { mediaUrl: string; mediaKind: 'photo' | 'voice' }
export const postMessage = (userId: string, text: string, postId?: string, media?: Attachment, key?: string) =>
  call<{ message: Message }>(`/${userId}`, { text, postId, key, ...media }).then((r) => r.message)
export const fetchOlder = (userId: string, before: string) => call<{ messages: Message[]; hasOlder: boolean }>(`/${userId}/older?before=${before}`)
export const postSeen = (userId: string) => call(`/${userId}/seen`, {})
export const postAnswer = (userId: string, accept: boolean) => call(`/${userId}/answer`, { accept })
export const postTyping = (userId: string) => call(`/${userId}/typing`, {})
