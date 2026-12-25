// Posts and comments received from the server during this session. Not stored on the device.
import { create } from 'zustand'
import type { Comment, Post } from '../types/models'

interface State {
  posts: Record<string, Post>
  comments: Record<string, Comment[]>
  putPosts: (posts: Post[]) => void
  setComments: (postId: string, list: Comment[]) => void
  clear: () => void
}

export const usePostCache = create<State>((set) => ({
  posts: {},
  comments: {},
  putPosts: (list) => set((s) => ({ posts: { ...s.posts, ...Object.fromEntries(list.map((p) => [p.id, p])) } })),
  setComments: (postId, list) => set((s) => ({ comments: { ...s.comments, [postId]: list } })),
  clear: () => set({ posts: {}, comments: {} }),
}))
