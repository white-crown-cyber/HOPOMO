// App state. Actions change local state only.
// BACKEND: each action below is where the matching API call belongs.
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { repository } from '../services/repository'
import { useAuth } from './authStore'
import { usePostCache } from './postCache'
import { useStories } from './storyStore'
import { useRelay } from './relayStore'
import { toPerson, toUser, useRemoteAuthors } from './remoteAuthors'
import { answerFollowRequest, fetchActivity, fetchCircle, saveFollow, saveLike, savePrivate, saveRepost, saveSave } from '../services/socialApi'
import { saveRead } from '../services/accountApi'
import { loadMarkedPosts } from '../services/sync'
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
  seenVisitAt: number // newest Signature visit already looked at
  seenRequestAt: number // newest message request already looked at
}

type Listed = 'liked' | 'reposted' | 'saved' | 'followed'

interface AppState extends Local {
  requested: string[] // private Signatures I asked to follow
  requests: string[] // people waiting for my answer
  isPrivate: boolean
  answerRequest: (userId: string, accept: boolean) => Promise<void>
  setPrivate: (on: boolean) => Promise<void>
  forgetPost: (postId: string) => void
  repostNotes: Record<string, string> // notes added on this visit
  repostWithNote: (postId: string, note: string) => void
  status: 'loading' | 'ready' | 'error'
  data?: Snapshot
  load: () => Promise<void>
  refreshActivity: () => Promise<void>
  toggle: (list: Listed, id: string) => void
  addPost: (post: Post) => void
  startChat: (userId: string) => string // returns the chat id, which is the other person's id
  markNotesRead: (ids: string[]) => void
  updateMe: (patch: Partial<User>) => void
  resetUserState: () => void
}

const initial: Local = {
  liked: [], reposted: [], saved: [], followed: [], myPosts: [], comments: {}, sent: {}, started: [],
  accepted: [], declined: [], readChats: [], readNotes: [], myProfile: {}, lastUserId: null, seenVisitAt: 0, seenRequestAt: 0,
}


export const useApp = create<AppState>()(
  persist(
    (set, get) => {
      return {
        ...initial,
        requested: [],
        requests: [],
        isPrivate: false,
        repostNotes: {},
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
              set({ followed: circle.following, requested: circle.requested, isPrivate: circle.isPrivate })
            }
            await loadMarkedPosts().catch(() => {}) // keeps what is shown if it fails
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
          set({ requests: activity.requests })
          set((s) => (s.data ? {
            data: { ...s.data, visitors: activity.visitors, notifications: activity.notifications.map((n) => ({ ...n, read: !!(n as { read?: boolean }).read })) },
          } : s))
        },
        answerRequest: async (userId, accept) => {
          await answerFollowRequest(userId, accept)
          set((s) => ({ requests: s.requests.filter((x) => x !== userId) }))
          await get().load()
        },
        setPrivate: async (on) => {
          await savePrivate(on)
          set({ isPrivate: on })
          await get().load()
        },
        forgetPost: (postId) => {
          usePostCache.getState().dropPost(postId)
          set((s) => ({ myPosts: s.myPosts.filter((p) => p.id !== postId) }))
        },
        repostWithNote: (postId, note) => {
          set((s) => ({ reposted: [...s.reposted.filter((x) => x !== postId), postId], repostNotes: { ...s.repostNotes, [postId]: note } }))
          void saveRepost(postId, true, note).catch(() => {
            set((s) => ({ reposted: s.reposted.filter((x) => x !== postId) }))
            toast('Could not save. Check your connection.')
          })
        },
        toggle: (list, value) => {
          // A second tap on "Requested" takes the request back.
          if (list === 'followed' && get().requested.includes(value)) {
            set((s) => ({ requested: s.requested.filter((x) => x !== value) }))
            void saveFollow(value, false).catch(() => { set((s) => ({ requested: [...s.requested, value] })); toast('Could not save. Check your connection.') })
            return
          }
          const on = !get()[list].includes(value)
          const apply = (add: boolean) =>
            set((s) => ({ [list]: add ? [...s[list].filter((x) => x !== value), value] : s[list].filter((x) => x !== value) }))
          apply(on)
          const save = list === 'liked' ? saveLike : list === 'followed'
            ? (id: string, add: boolean) => saveFollow(id, add).then(({ state }) => {
              if (state !== 'requested') return
              apply(false)
              set((s) => ({ requested: [...new Set([...s.requested, id])] }))
            })
            : list === 'saved' ? saveSave : saveRepost
          // Shown at once; put back if the server could not save it.
          void save(value, on).catch(() => { apply(!on); toast('Could not save. Check your connection.') })
        },
        addPost: (post) => set((s) => ({ myPosts: [post, ...s.myPosts] })),
        startChat: (userId) => {
          if (!get().started.includes(userId)) set((s) => ({ started: [...s.started, userId] }))
          return userId
        },
        markNotesRead: (ids) => {
          set((s) => ({ readNotes: [...new Set([...s.readNotes, ...ids])] }))
          void saveRead(ids).catch(() => {}) // still marked on this device
        },
        updateMe: (patch) => set((s) => ({ myProfile: { ...s.myProfile, ...patch } })),
        resetUserState: () => {
          usePostCache.getState().clear()
          useRemoteAuthors.getState().clear()
          useRelay.getState().clear()
          useStories.getState().clear()
          set({
          liked: [], reposted: [], saved: [], followed: [], myPosts: [], requested: [], requests: [], isPrivate: false,
          comments: {}, sent: {}, started: [], accepted: [], declined: [],
          readChats: [], readNotes: [], myProfile: {}, lastUserId: null,
          })
        },
      }
    },
    {
      name: 'hopomo-local',
      version: 6,
      // Older versions stored likes as "signed" and a drawn signature on the profile; both are gone.
      migrate: (old, version) => {
        // Version 5 removed the sample people: forget that this device "followed" them.
        const sample = ['nabila', 'arif', 'mitu', 'sami']
        const state = old as { followed?: string[] } | undefined
        // Version 6: posts live on the server, so old device copies must not bring deleted ones back.
        if (old) (old as { myPosts?: Post[] }).myPosts = []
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
        myPosts: [] as Post[],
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

// Bonded (called Circle in the code): people I follow who also follow me.
export function useCircle(): User[] {
  const followed = useApp((s) => s.followed)
  return useUsers().filter((u) => u.followsMe && followed.includes(u.id))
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
  const chats = useRelay((s) => s.chats)
  const pending = useRelay((s) => s.pending)
  const started = useApp((s) => s.started)
  const people = useUsers()
  // Chats I opened but have not written in yet.
  const fresh: Conversation[] = started
    .filter((userId) => people.some((u) => u.id === userId) && !chats.some((c) => c.userId === userId))
    .map((userId) => ({ id: userId, userId, request: false, unread: false, messages: [] }))
  return [...chats, ...fresh]
    .map((c) => ({ ...c, messages: [...c.messages, ...(pending[c.userId] ?? [])] }))
    .sort((a, b) => lastAt(b) - lastAt(a))
}

export function useNotifications(): Notification[] {
  const base = useApp((s) => s.data!.notifications)
  const read = useApp((s) => s.readNotes)
  return base.map((n) => ({ ...n, read: n.read || read.includes(n.id) }))
}
