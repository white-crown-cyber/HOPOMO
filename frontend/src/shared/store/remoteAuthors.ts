import { create } from 'zustand'
import type { User } from '../types/models'

interface State {
  byId: Record<string, User>
  setMany: (users: User[]) => void
}

export const useRemoteAuthors = create<State>((set) => ({
  byId: {},
  setMany: (users) =>
    set((s) => {
      const next = { ...s.byId }
      for (const u of users) next[u.id] = u
      return { byId: next }
    }),
}))

export function toUser(a: { id: string; username: string; displayName: string; avatarUrl: string | null; verified?: boolean }): User {
  return {
    id: a.id,
    name: a.displayName,
    handle: a.username,
    bio: '',
    avatar: a.avatarUrl ?? undefined,
    followers: 0,
    following: 0,
    followsMe: false,
    verified: a.verified ?? false,
    joinedAt: Date.now(),
  }
}
