// What the app starts with before the server has data: nothing. No sample people or posts.
import type { Snapshot } from '../types/models'

export const snapshot: Snapshot = {
  me: {
    id: 'me', name: 'Your Name', handle: 'you', bio: 'Write a short bio in Edit Signature.',
    followers: 0, following: 0, followsMe: false, joinedAt: Date.now(),
  },
  users: [],
  posts: [],
  notifications: [],
  conversations: [],
  visitors: [],
  trending: [],
}
