// Conversations from the server. Not stored on the device.
import { create } from 'zustand'
import { fetchChats, postAnswer, postMessage, postSeen, type Attachment } from '../services/relayApi'
import { toast } from '../components/toast'
import type { Conversation, Message } from '../types/models'
import { toUser, useRemoteAuthors } from './remoteAuthors'

interface State {
  chats: Conversation[]
  pending: Record<string, Message[]> // on the way to the server, by the other person's id
  refresh: () => Promise<void>
  send: (userId: string, text: string, postId?: string, media?: Attachment) => Promise<boolean>
  markSeen: (userId: string) => Promise<void>
  answerRequest: (userId: string, accept: boolean) => Promise<void>
  clear: () => void
}

let session = 0 // answers that arrive after sign-out are thrown away

export const useRelay = create<State>((set, get) => ({
  chats: [],
  pending: {},

  refresh: async () => {
    const mine = session
    const data = await fetchChats().catch(() => null) // keep what is shown; the next check tries again
    if (!data || mine !== session) return
    useRemoteAuthors.getState().setMany(data.people.map(toUser)) // people first, so every chat has a name
    set({ chats: data.chats })
  },

  send: async (userId, text, postId, media) => {
    const mine = session
    const draft: Message = { id: `draft-${Date.now()}-${Math.random()}`, fromMe: true, text, postId, ...media, createdAt: Date.now(), status: 'Relaying' }
    const without = (s: State) => ({ ...s.pending, [userId]: (s.pending[userId] ?? []).filter((m) => m.id !== draft.id) })
    set((s) => ({ pending: { ...s.pending, [userId]: [...(s.pending[userId] ?? []), draft] } }))
    try {
      const saved = await postMessage(userId, text, postId, media)
      if (mine !== session) return true
      set((s) => {
        const chat = s.chats.find((c) => c.userId === userId) ?? { id: userId, userId, request: false, unread: false, messages: [] }
        const messages = [...chat.messages.filter((m) => m.id !== saved.id), saved]
        return { pending: without(s), chats: [...s.chats.filter((c) => c.userId !== userId), { ...chat, request: false, messages }] }
      })
      return true
    } catch (e) {
      set((s) => ({ pending: without(s) }))
      toast(e instanceof Error ? e.message : 'Message could not be sent.')
      return false
    }
  },

  markSeen: async (userId) => {
    if (document.hidden) return
    set((s) => ({ chats: s.chats.map((c) => (c.userId === userId ? { ...c, unread: false } : c)) }))
    await postSeen(userId).catch(() => {}) // the next check shows it unread again
  },

  answerRequest: async (userId, accept) => {
    set((s) => ({ chats: accept ? s.chats.map((c) => (c.userId === userId ? { ...c, request: false } : c)) : s.chats.filter((c) => c.userId !== userId) }))
    await postAnswer(userId, accept).catch(() => toast('Could not save. Check your connection.'))
    await get().refresh()
  },

  clear: () => { session += 1; set({ chats: [], pending: {} }) },
}))
