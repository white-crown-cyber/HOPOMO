// Data models shared by the UI and the repository. A real API should return these shapes.
export interface User {
  id: string
  name: string
  handle: string // username, shown as @handle
  bio: string
  avatar?: string
  banner?: string // wide picture behind the Signature picture
  followers: number
  following: number
  followsMe: boolean
  blockedByMe?: boolean
  isPrivate?: boolean
  verified?: boolean // official badge, decided by the server
  location?: string
  joinedAt: number
}

export interface Comment {
  id: string
  parentId?: string
  likes?: number
  likedByMe?: boolean
  authorId: string
  text: string
  createdAt: number
}

export type PostKind = 'photo' | 'text' | 'video'

export type Visibility = 'public' | 'followers' | 'private'

export interface Post {
  id: string
  authorId: string
  kind: PostKind
  text: string
  media?: string
  poster?: string
  createdAt: number
  likes: number
  reposts: number
  comments: Comment[]
  visibility?: Visibility
  reposters?: { id: string; name: string; note: string }[] // only people Bonded with me
  myRepostNote?: string
  commentCount?: number // from the server; the comments themselves load when opened
}

export interface Notification {
  id: string
  userId: string
  text: string
  link: string
  createdAt: number
  read: boolean
}

export type MessageStatus = 'Relaying' | 'Received' | 'Seen'

export interface Message {
  mediaUrl?: string
  mediaKind?: 'photo' | 'voice'
  id: string
  fromMe: boolean
  text: string
  createdAt: number
  status?: MessageStatus // only for messages I sent
  postId?: string // a post shared in this message
}

export interface Conversation {
  hasOlder?: boolean
  id: string
  userId: string
  request: boolean
  unread: boolean
  messages: Message[]
  typing?: boolean // the other person is writing now
}

export interface Visit {
  userId: string
  at: number
}

export interface Snapshot {
  me: User
  users: User[]
  posts: Post[]
  notifications: Notification[]
  conversations: Conversation[]
  visitors: Visit[] // who recently opened my profile (sample data until there is a server)
  trending: string[]
}
