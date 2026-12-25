// All sample content lives here. Nothing in this file comes from real people.
import type { Snapshot, User } from '../types/models'
import evening from '../../assets/sample/evening.jpg'
import field from '../../assets/sample/field.jpg'
import river from '../../assets/sample/river.jpg'
import tea from '../../assets/sample/tea.jpg'
import rain from '../../assets/sample/rain.jpg'
import riverPoster from '../../assets/sample/river-tall.jpg'
import riverVideo from '../../assets/sample/river.mp4'
import eveningPoster from '../../assets/sample/evening-tall.jpg'
import eveningVideo from '../../assets/sample/evening.mp4'
import rainPoster from '../../assets/sample/rain-tall.jpg'
import rainVideo from '../../assets/sample/rain.mp4'

const now = Date.now()
const ago = (hours: number) => now - hours * 3_600_000

const user = (id: string, name: string, handle: string, bio: string, extra: Partial<User> = {}): User => ({
  id, name, handle, bio, followers: 120, following: 80, followsMe: false, joinedAt: ago(24 * 200), ...extra,
})

export const snapshot: Snapshot = {
  me: user('me', 'Your Name', 'you', 'Write a short bio in Edit Signature.', { followers: 48, following: 2, location: 'Dhaka, Bangladesh', joinedAt: ago(24 * 90) }),
  users: [
    user('nabila', 'Nabila Rahman', 'nabila.r', 'Photos from walks around Sylhet.', {
      avatar: tea, location: 'Sylhet', followers: 2140, followsMe: true,
    }),
    user('arif', 'Arif Hossain', 'arif.h', 'Learning to film short stories on a phone.', { followers: 640, followsMe: true }),
    user('mitu', 'Mitu Das', 'mitu.draws', 'Sketches, colours and too much tea.', { followers: 1320 }),
    user('sami', 'Sami Chowdhury', 'sami.c', 'Cycling, rivers, early mornings.', { avatar: field, followers: 385 }),
  ],
  posts: [
    { id: 'p1', authorId: 'nabila', kind: 'photo', text: 'The river was completely still this morning.', media: river, createdAt: ago(2), likes: 214, reposts: 12,
      comments: [{ id: 'c1', authorId: 'sami', text: 'Which side of the bridge is this?', createdAt: ago(1) }] },
    { id: 'p2', authorId: 'mitu', kind: 'text', text: 'Small rule I am trying this week: draw one thing before opening any app.', createdAt: ago(5), likes: 87, reposts: 3, comments: [] },
    { id: 'p3', authorId: 'arif', kind: 'video', text: 'First try at a slow evening shot.', media: eveningVideo, poster: eveningPoster, createdAt: ago(9), likes: 56, reposts: 4, comments: [] },
    { id: 'p4', authorId: 'sami', kind: 'photo', text: 'Forty kilometres for this view. Worth it.', media: field, createdAt: ago(26), likes: 133, reposts: 9, comments: [] },
    { id: 'p5', authorId: 'nabila', kind: 'video', text: 'Water before the boats arrive.', media: riverVideo, poster: riverPoster, createdAt: ago(30), likes: 402, reposts: 31, comments: [] },
    { id: 'p6', authorId: 'mitu', kind: 'photo', text: 'Colour study from the tea stall corner.', media: tea, createdAt: ago(49), likes: 61, reposts: 2, comments: [] },
    { id: 'p7', authorId: 'sami', kind: 'video', text: 'Rain on the way home.', media: rainVideo, poster: rainPoster, createdAt: ago(55), likes: 98, reposts: 7, comments: [] },
    { id: 'p8', authorId: 'arif', kind: 'photo', text: 'Location scouting for the next film.', media: evening, createdAt: ago(70), likes: 45, reposts: 1, comments: [] },
    { id: 'p9', authorId: 'arif', kind: 'photo', text: 'Cloudy days make soft light.', media: rain, createdAt: ago(96), likes: 29, reposts: 0, comments: [] },
    { id: 'p10', authorId: 'me', kind: 'photo', text: 'Tea break between two long edits.', media: tea, createdAt: ago(12), likes: 18, reposts: 1, comments: [] },
    { id: 'p11', authorId: 'me', kind: 'text', text: 'Started building Hopomo today. Slowly, on purpose.', createdAt: ago(40), likes: 9, reposts: 0, comments: [] },
  ],
  notifications: [
    { id: 'n1', userId: 'nabila', text: 'started following you.', link: '/profile/nabila', createdAt: ago(3), read: false },
    { id: 'n3', userId: 'mitu', text: 'liked your post.', link: '/post/p10', createdAt: ago(2), read: false },
    { id: 'n4', userId: 'sami', text: 'commented on your post.', link: '/post/p10', createdAt: ago(1), read: false },
    { id: 'n2', userId: 'arif', text: 'started following you.', link: '/profile/arif', createdAt: ago(20), read: true },
  ],
  conversations: [
    { id: 'r1', userId: 'nabila', request: false, unread: true, messages: [
      { id: 'm1', fromMe: true, text: 'Loved the river photo.', createdAt: ago(3), status: 'Seen' },
      { id: 'm2', fromMe: false, text: 'Thank you! Come along next time.', createdAt: ago(1) },
    ] },
    { id: 'r2', userId: 'arif', request: false, unread: false, messages: [
      { id: 'm3', fromMe: true, text: 'Send me the clip when it is ready.', createdAt: ago(8), status: 'Received' },
    ] },
    { id: 'r3', userId: 'mitu', request: true, unread: true, messages: [
      { id: 'm4', fromMe: false, text: 'Hi, I liked your work. Can we talk about a collab?', createdAt: ago(6) },
    ] },
  ],
  visitors: [
    { userId: 'nabila', at: ago(1) }, { userId: 'sami', at: ago(3) }, { userId: 'mitu', at: ago(7) },
    { userId: 'arif', at: ago(26) }, { userId: 'nabila', at: ago(50) },
  ],
  trending: ['river', 'morning', 'tea', 'rain', 'film'],
}
