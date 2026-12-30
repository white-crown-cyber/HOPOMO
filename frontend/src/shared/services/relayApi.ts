// Messages and Crews on the server.
import type { Conversation, CrewRole, Message } from '../types/models'
import type { ApiPerson } from './socialApi'

async function call<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/relay${url}`, body === undefined
    ? { credentials: 'include' }
    : { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = (await res.json().catch(() => ({}))) as { success?: boolean; message?: unknown }
  if (!res.ok || !data.success) throw new Error(typeof data.message === 'string' ? data.message : 'That did not work. Please try again.')
  return data as T
}

export const fetchChats = () => call<{ chats: Conversation[]; people: ApiPerson[] }>('')
export interface Attachment { mediaUrl: string; mediaKind: 'photo' | 'voice' | 'video' | 'file'; fileName?: string }
export interface Extras { replyTo?: string; poll?: { choices: string[]; many: boolean } }
export const postMessage = (chatId: string, text: string, postId?: string, media?: Attachment, key?: string, extras?: Extras) =>
  call<{ message: Message }>(`/${chatId}`, { text, postId, key, ...media, ...extras }).then((r) => r.message)
export const fetchOlder = (chatId: string, before: string) => call<{ messages: Message[]; hasOlder: boolean }>(`/${chatId}/older?before=${before}`)
export const postSeen = (chatId: string) => call(`/${chatId}/seen`, {})
export const postAnswer = (chatId: string, accept: boolean) => call(`/${chatId}/answer`, { accept })
export const postTyping = (chatId: string) => call(`/${chatId}/typing`, {})

export const reactTo = (id: string, emoji: string | null) => call(`/messages/${id}/react`, { emoji })
export const editMessage = (id: string, text: string) => call(`/messages/${id}/edit`, { text })
export const deleteMessage = (id: string, everyone: boolean) => call(`/messages/${id}/delete`, { everyone })
export const starMessage = (id: string, on: boolean) => call(`/messages/${id}/star`, { on })
export const pinMessage = (id: string, on: boolean) => call(`/messages/${id}/pin`, { on })
export const votePoll = (id: string, choice: number) => call(`/messages/${id}/vote`, { choice })
export const forwardMessage = (id: string, to: string[]) => call(`/messages/${id}/forward`, { to })
export const searchChat = (chatId: string, q: string) => call<{ messages: Message[] }>(`/${chatId}/search?q=${encodeURIComponent(q)}`).then((r) => r.messages)
export const fetchStarred = (chatId: string) => call<{ messages: Message[] }>(`/${chatId}/starred`).then((r) => r.messages)
export const setChatTimer = (chatId: string, seconds: number) => call(`/${chatId}/timer`, { seconds })

export interface CrewMember extends ApiPerson { role: CrewRole; readAt: number }
export interface CrewInfo {
  id: string; name: string; description: string; photo?: string; createdAt: number
  role: CrewRole; muted: boolean
  whoSends: 'all' | 'admins'; whoEdits: 'all' | 'admins'; whoAdds: 'all' | 'admins'
  canEdit: boolean; canAdd: boolean; inviteCode?: string
  members: CrewMember[]
}
export interface InvitePreview { id: string; name: string; description: string; photo?: string; members: number; joined: boolean }

export const fetchCandidates = () => call<{ people: ApiPerson[] }>('/crews/candidates').then((r) => r.people)
export const createCrew = (body: { name: string; description: string; photo?: string; members: string[] }) => call<{ id: string }>('/crews', body).then((r) => r.id)
export const fetchCrew = (id: string) => call<{ info: CrewInfo }>(`/crews/${id}`).then((r) => r.info)
export const updateCrew = (id: string, body: Partial<Pick<CrewInfo, 'name' | 'description' | 'whoSends' | 'whoEdits' | 'whoAdds'>> & { photo?: string | null }) => call(`/crews/${id}`, body)
export const addCrewMembers = (id: string, members: string[]) => call(`/crews/${id}/members`, { members })
export const changeMember = (id: string, userId: string, body: { role?: CrewRole; remove?: boolean }) => call(`/crews/${id}/members/${userId}`, body)
export const muteCrew = (id: string, on: boolean) => call(`/crews/${id}/mute`, { on })
export const resetInvite = (id: string) => call(`/crews/${id}/invite`, {})
export const leaveCrew = (id: string) => call(`/crews/${id}/leave`, {})
export const closeCrew = (id: string) => call(`/crews/${id}/close`, {})
export const fetchInvite = (code: string) => call<{ preview: InvitePreview }>(`/invite/${encodeURIComponent(code)}`).then((r) => r.preview)
export const joinCrew = (code: string) => call<{ id: string }>(`/invite/${encodeURIComponent(code)}`, {}).then((r) => r.id)
export const setChatPrefs = (chatId: string, body: { pinned?: boolean; archived?: boolean; muted?: boolean }) => call(`/${chatId}/prefs`, body)
export const clearChat = (chatId: string) => call(`/${chatId}/clear`, {})
