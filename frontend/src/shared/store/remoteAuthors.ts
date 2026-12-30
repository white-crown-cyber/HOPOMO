import { create } from 'zustand'
import type { ApiPerson } from '../services/socialApi'
import type { User } from '../types/models'

interface State {
  byId: Record<string, User>
  setMany: (users: User[]) => void
  setProfile: (user: User) => void
  clear: () => void
}

export const useRemoteAuthors = create<State>((set) => ({
  byId: {},
  setMany: (users) =>
    set((s) => {
      const next = { ...s.byId }
      // A post only carries the basics: keep what a full profile already told us.
      for (const u of users) next[u.id] = next[u.id] ? { ...next[u.id], name: u.name, handle: u.handle, avatar: u.avatar, verified: u.verified } : u
      return { byId: next }
    }),
  setProfile: (user) => set((s) => ({ byId: { ...s.byId, [user.id]: user } })),
  clear: () => set({ byId: {} }),
}))

export function toUser(a: { id: string; username: string; displayName: string; avatarUrl: string | null; verified?: boolean; isPrivate?: boolean }): User {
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
    isPrivate: a.isPrivate ?? false,
    joinedAt: Date.now(),
  }
}

// Followers are counted without me: the screen adds one while I am following.
export function toPerson(p: ApiPerson): User {
  return {
    ...toUser(p),
    bio: p.bio ?? '',
    banner: p.bannerUrl ?? undefined,
    location: p.location ?? undefined,
    followers: (p.followers ?? 0) - (p.followedByMe ? 1 : 0),
    following: p.following ?? 0,
    followsMe: p.followsMe ?? false,
    isPrivate: p.isPrivate ?? false,
    blockedByMe: p.blockedByMe ?? false,
    joinedAt: p.joinedAt,
  }
}
