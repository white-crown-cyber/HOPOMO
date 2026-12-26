// App state. Actions change local state only.
// BACKEND: each action below is where the matching API call belongs.
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { repository } from '../services/repository'
import { useAuth } from './authStore'
import { usePostCache } from './postCache'
import { toPerson, toUser, useRemoteAuthors } from './remoteAuthors'
import { fetchActivity, fetchCircle, saveFollow, saveLike } from '../services/socialApi'
import { toast } from '../components/toast'
import type { Comment, Conversation, Notification, Post, Snapshot, User } from '../types/models'

// What the person did on this device. Merged over the sample data after loading.
interface Local {
  liked: string[]
  reposted: string[]
  saved: string[]
  followed: string[]
  myPosts: Post[]
  comments: Record<string, Comment[]>
  sent: Record<string, Conversation['messages']>
  started: string[] // people I opened a new chat with: chat id is "new-<userId>"
  accepted: string[]
  declined: string[]
  readChats: string[]
  readNotes: string[]
  myProfile: Partial<User>
  lastUserId: string | null
}

type Listed = 'liked' | 'reposted' | 'saved' | 'followed'

interface AppState extends Local {
  status: 'loading' | 'ready' | 'error'
  data?: Snapshot
  load: () => Promise<void>
  refreshActivity: () => Promise<void>
  toggle: (list: Listed, id: string) => void
  addPost: (post: Post) => void
  send: (chatId: string, text: string, postId?: string) => void
  sendPost: (userId: string, postId: string) => string // returns the chat id
  startChat: (userId: string) => string
  answerRequest: (chatId: string, accept: boolean) => void
  markChatRead: (chatId: string) => void
  markNotesRead: (ids: string[]) => void
  updateMe: (patch: Partial<User>) => void
  resetUserState: () => void
}

const initial: Local = {
  liked: [], reposted: [], saved: [], followed: [], myPosts: [], comments: {}, sent: {}, started: [],
  accepted: [], declined: [], readChats: [], readNotes: [], myProfile: {}, lastUserId: null,
}

const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

export const useApp = create<AppState>()(
  persist(
    (set, get) => {
      // Without a server a message can never be delivered, so it honestly stays "Relaying".
      const push = (chatId: string, text: string, postId?: string) =>
        set((s) => ({ sent: { ...s.sent, [chatId]: [...(s.sent[chatId] ?? []), { id: id(), fromMe: true, text, postId, createdAt: Date.now(), status: 'Relaying' as const }] } }))
      const chatFor = (userId: string) => {
        const existing = get().data?.conversations.find((c) => c.userId === userId)
        if (existing) return existing.id
        if (!get().started.includes(userId)) set((s) => ({ started: [...s.started, userId] }))
        return `new-${userId}`
      }
      return {
        ...initial,
        status: 'loading',
        load: async () => {
          set((s) => ({ status: s.data ? 'ready' : 'loading' }))
          try {
            const data = await repository.load()
            // If this fails the app still opens; follows are simply read again next time.
            const circle = await fetchCircle().catch(() => null)
            if (circle) {
              const people = circle.people.map(toPerson)
              people.forEach(useRemoteAuthors.getState().setProfile)
              data.users = people
              data.me = { ...data.me, followers: circle.followerCount, joinedAt: circle.joinedAt ?? data.me.joinedAt }
              set({ followed: circle.following })
            }
            set({ data, status: 'ready' })
            await get().refreshActivity()
          } catch {
            set((s) => ({ status: s.data ? 'ready' : 'error' }))
          }
        },
        refreshActivity: async () => {
          const activity = await fetchActivity().catch(() => null) // keep what is shown if it fails
          if (!activity) return
          useRemoteAuthors.getState().setMany(activity.people.map(toUser))
          set((s) => (s.data ? {
            data: { ...s.data, visitors: activity.visitors, notifications: activity.notifications.map((n) => ({ ...n, read: false })) },
          } : s))
        },
        toggle: (list, value) => {
          const on = !get()[list].includes(value)
          const apply = (add: boolean) =>
            set((s) => ({ [list]: add ? [...s[list].filter((x) => x !== value), value] : s[list].filter((x) => x !== value) }))
          apply(on)
          const save = list === 'liked' ? saveLike : list === 'followed' ? saveFollow : null
          // Shown at once; put back if the server could not save it.
          void save?.(value, on).catch(() => { apply(!on); toast('Could not save. Check your connection.') })
        },
        addPost: (post) => set((s) => ({ myPosts: [post, ...s.myPosts] })),
        send: (chatId, text, postId) => push(chatId, text, postId),
        startChat: (userId) => chatFor(userId),
        sendPost: (userId, postId) => {
          const chatId = chatFor(userId)
          push(chatId, '', postId)
          return chatId
        },
        answerRequest: (chatId, accept) =>
          set((s) => (accept ? { accepted: [...s.accepted, chatId] } : { declined: [...s.declined, chatId] })),
        markChatRead: (chatId) => set((s) => (s.readChats.includes(chatId) ? s : { readChats: [...s.readChats, chatId] })),
        markNotesRead: (ids) => set((s) => ({ readNotes: [...new Set([...s.readNotes, ...ids])] })),
        updateMe: (patch) => set((s) => ({ myProfile: { ...s.myProfile, ...patch } })),
        resetUserState: () => {
          usePostCache.getState().clear()
          useRemoteAuthors.getState().clear()
          set({
          liked: [], reposted: [], saved: [], followed: [], myPosts: [],
          comments: {}, sent: {}, started: [], accepted: [], declined: [],
          readChats: [], readNotes: [], myProfile: {}, lastUserId: null,
          })
        },
      }
    },
    {
      name: 'hopomo-local',
      version: 5,
      // Older versions stored likes as "signed" and a drawn signature on the profile; both are gone.
      migrate: (old, version) => {
        // Version 5 removed the sample people: forget that this device "followed" them.
        const sample = ['nabila', 'arif', 'mitu', 'sami']
        const state = old as { followed?: string[] } | undefined
        if (state?.followed) state.followed = state.followed.filter((x) => !sample.includes(x))
        if (version < 4) {
          // Drop potentially account-scoped stale state from older schema.
          const { myProfile: _mp, lastUserId: _lu, ...rest } = (old ?? {}) as Record<string, unknown>
          void _mp
          void _lu
          return { ...initial, ...rest, lastUserId: null, myProfile: {} } as unknown as AppState
        }
        const { signed, myProfile, ...rest } = (old ?? {}) as Record<string, unknown> & { signed?: string[]; myProfile?: Record<string, unknown> }
        const { signature: _drop, ...profile } = myProfile ?? {}
        void _drop
        return { ...initial, ...rest, liked: (rest.liked as string[] | undefined) ?? signed ?? [], myProfile: profile } as unknown as AppState
      },
      // Loaded data is not stored. Video files only live until reload, so those posts are not stored either.
      partialize: (s) => ({
        ...(Object.fromEntries(Object.keys(initial).map((key) => [key, s[key as keyof Local]])) as unknown as Local),
        myPosts: s.myPosts.filter((p) => !p.media?.startsWith('blob:')),
        lastUserId: s.lastUserId,
      }),
    },
  ),
)

// Selectors. Components use these so they never depend on the sample data directly.
export function useMe(): User {
  const base = useApp((s) => s.data!.me)
  const patch = useApp((s) => s.myProfile)
  const following = useApp((s) => s.followed.length)
  const authUser = useAuth((s) => s.user)
  const verified = useAuth((s) => s.status === 'signedIn' && !!s.user?.verified)
  const authBase: Partial<User> = authUser
    ? {
        id: authUser.id,
        name: authUser.displayName,
        handle: authUser.username,
        bio: authUser.bio ?? base.bio,
        avatar: authUser.avatarUrl ?? base.avatar,
        banner: authUser.bannerUrl ?? undefined,
        location: authUser.location ?? undefined,
        verified: authUser.verified ?? verified,
      }
    : {}
  return { ...base, ...authBase, ...patch, following, verified }
}

export function useUsers(): User[] {
  const me = useMe()
  const known = useApp((s) => s.data!.users)
  const seen = useRemoteAuthors((s) => s.byId)
  const others = new Map([...known, ...Object.values(seen)].map((u) => [u.id, u]))
  others.delete(me.id)
  return [me, ...others.values()]
}

// Bonds (called Circle in the code): people I follow who also follow me.
export function useCircle(): User[] {
  const followed = useApp((s) => s.followed)
  return useApp((s) => s.data!.users).filter((u) => u.followsMe && followed.includes(u.id))
}

export function usePosts(): Post[] {
  const base = useApp((s) => s.data!.posts)
  const mine = useApp((s) => s.myPosts)
  const server = usePostCache((s) => s.posts)
  const comments = useApp((s) => s.comments)
  const myId = useMe().id
  // Things made on this device are stored as "me"; show them under the account's real id.
  const own = <T extends { authorId: string }>(item: T): T => (item.authorId === 'me' ? { ...item, authorId: myId } : item)
  // The server copy wins over the copy kept on this device.
  return [...mine.filter((p) => !server[p.id]), ...Object.values(server), ...base]
    .map((p) => own({ ...p, comments: [...p.comments, ...(comments[p.id] ?? [])].map(own) }))
    .sort((a, b) => b.createdAt - a.createdAt)
}

const lastAt = (c: Conversation) => c.messages[c.messages.length - 1]?.createdAt ?? Date.now()

export function useConversations(): Conversation[] {
  const base = useApp((s) => s.data!.conversations)
  const { sent, accepted, declined, readChats, started } = useApp()
  const people = useApp((s) => s.data!.users)
  const fresh: Conversation[] = started
    .filter((userId) => people.some((u) => u.id === userId) && !base.some((c) => c.userId === userId))
    .map((userId) => ({ id: `new-${userId}`, userId, request: false, unread: false, messages: [] }))
  return [...base, ...fresh]
    .filter((c) => !declined.includes(c.id))
    .map((c) => ({
      ...c,
      request: c.request && !accepted.includes(c.id),
      unread: c.unread && !readChats.includes(c.id),
      messages: [...c.messages, ...(sent[c.id] ?? [])],
    }))
    .sort((a, b) => lastAt(b) - lastAt(a))
}

export function useNotifications(): Notification[] {
  const base = useApp((s) => s.data!.notifications)
  const read = useApp((s) => s.readNotes)
  return base.map((n) => ({ ...n, read: n.read || read.includes(n.id) }))
}
