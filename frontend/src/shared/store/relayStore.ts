// Conversations from the server. Not stored on the device.
import { create } from 'zustand'
import { fetchChats, fetchOlder, postAnswer, postMessage, postSeen, type Attachment, type Extras } from '../services/relayApi'
import { toast } from '../components/toast'
import type { Conversation, Message } from '../types/models'
import { toUser, useRemoteAuthors } from './remoteAuthors'

interface State {
  chats: Conversation[]
  pending: Record<string, Message[]> // on the way to the server, by the other person's id
  refresh: () => Promise<void>
  send: (userId: string, text: string, postId?: string, media?: Attachment, extras?: Extras) => Promise<boolean>
  // Changes one message on screen straight away, then asks the server (null removes it).
  act: (userId: string, id: string, change: ((m: Message) => Message | null) | null, request: () => Promise<unknown>) => Promise<boolean>
  markSeen: (userId: string) => Promise<void>
  loadOlder: (userId: string) => Promise<void>
  ended: Record<string, boolean> // the first message of this conversation is already here
  answerRequest: (userId: string, accept: boolean) => Promise<void>
  clear: () => void
}

let session = 0 // answers that arrive after sign-out are thrown away

export const useRelay = create<State>((set, get) => ({
  chats: [],
  pending: {},
  ended: {},

  refresh: async () => {
    const mine = session
    const data = await fetchChats().catch(() => null) // keep what is shown; the next check tries again
    if (!data || mine !== session) return
    useRemoteAuthors.getState().setMany(data.people.map(toUser)) // people first, so every chat has a name
    // The server sends only the newest page: keep the older messages already on screen.
    set((s) => ({
      chats: data.chats.map((chat) => {
        const first = chat.messages[0]
        const held = s.chats.find((c) => c.userId === chat.userId)?.messages ?? []
        const seen = chat.messages.some((m) => m.status === 'Seen')
        const earlier = first ? held.filter((m) => m.createdAt < first.createdAt && (!m.expiresAt || m.expiresAt > Date.now())).map((m) => (seen && m.fromMe ? { ...m, status: 'Seen' as const } : m)) : []
        return { ...chat, messages: [...earlier, ...chat.messages], hasOlder: chat.hasOlder && !s.ended[chat.userId] }
      }),
    }))
  },

  act: async (userId, id, change, request) => {
    if (change) {
      set((s) => ({ chats: s.chats.map((c) => (c.userId === userId ? { ...c, messages: c.messages.flatMap((m) => (m.id === id ? change(m) ?? [] : m)) } : c)) }))
    }
    try {
      await request()
      return true
    } catch (e) {
      toast(e instanceof Error ? e.message : 'That did not work. Please try again.')
      return false
    } finally {
      await get().refresh()
    }
  },

  send: async (userId, text, postId, media, extras) => {
    const mine = session
    const draft: Message = { id: `draft-${Date.now()}-${Math.random()}`, fromMe: true, text, postId, ...media, createdAt: Date.now(), status: 'Relaying',
      mediaKind: extras?.poll ? 'poll' : media?.mediaKind,
      reply: extras?.replyTo ? (() => {
        const quoted = get().chats.find((c) => c.userId === userId)?.messages.find((m) => m.id === extras.replyTo)
        return quoted && { id: quoted.id, name: quoted.fromMe ? 'You' : quoted.senderName ?? '', text: quoted.preview ?? quoted.text }
      })() : undefined,
    }
    const without = (s: State) => ({ ...s.pending, [userId]: (s.pending[userId] ?? []).filter((m) => m.id !== draft.id) })
    set((s) => ({ pending: { ...s.pending, [userId]: [...(s.pending[userId] ?? []), draft] } }))
    try {
      // The same key on every try, so the server keeps only one copy.
      const key = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
      let saved: Message | undefined
      while (!saved) {
        try {
          saved = await postMessage(userId, text, postId, media, key, extras)
        } catch (e) {
          // No connection: it stays "Relaying" and goes when the network is back.
          if (!(e instanceof TypeError)) throw e
          await new Promise<void>((resolve) => {
            const go = () => { window.removeEventListener('online', go); window.clearTimeout(timer); resolve() }
            const timer = window.setTimeout(go, 5000)
            window.addEventListener('online', go)
          })
          if (mine !== session) return true
        }
      }
      if (mine !== session) return true
      set((s) => {
        const chat = s.chats.find((c) => c.userId === userId) ?? { id: userId, userId, request: false, unread: false, messages: [] }
        const messages = [...chat.messages.filter((m) => m.id !== saved!.id), saved!]
        return { pending: without(s), chats: [...s.chats.filter((c) => c.userId !== userId), { ...chat, request: false, messages }] }
      })
      return true
    } catch (e) {
      set((s) => ({ pending: without(s) }))
      toast(e instanceof Error ? e.message : 'Message could not be sent.')
      return false
    }
  },

  loadOlder: async (userId) => {
    const mine = session
    const first = get().chats.find((c) => c.userId === userId)?.messages[0]
    if (!first) return
    const page = await fetchOlder(userId, first.id).catch(() => { toast('Could not load older messages.'); return null })
    if (!page || mine !== session) return
    set((s) => ({
      ended: page.hasOlder ? s.ended : { ...s.ended, [userId]: true },
      chats: s.chats.map((c) => {
        if (c.userId !== userId) return c
        const known = new Set(c.messages.map((m) => m.id))
        return { ...c, hasOlder: page.hasOlder, messages: [...page.messages.filter((m) => !known.has(m.id)), ...c.messages] }
      }),
    }))
  },

  markSeen: async (userId) => {
    if (document.hidden) return
    set((s) => ({ chats: s.chats.map((c) => (c.userId === userId ? { ...c, unread: false, unreadCount: 0, mentioned: undefined } : c)) }))
    await postSeen(userId).catch(() => {}) // the next check shows it unread again
  },

  answerRequest: async (userId, accept) => {
    set((s) => ({ chats: accept ? s.chats.map((c) => (c.userId === userId ? { ...c, request: false } : c)) : s.chats.filter((c) => c.userId !== userId) }))
    await postAnswer(userId, accept).catch(() => toast('Could not save. Check your connection.'))
    await get().refresh()
  },

  clear: () => { session += 1; set({ chats: [], pending: {}, ended: {} }) },
}))
