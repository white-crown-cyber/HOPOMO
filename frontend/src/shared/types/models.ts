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
  destination?: 'home' | 'snips'
  more?: string[] // further photos
  views?: number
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
  mediaKind?: 'photo' | 'voice' | 'video' | 'file' | 'poll' | 'event'
  senderId?: string
  senderName?: string
  fileName?: string
  deleted?: boolean
  edited?: boolean
  forwarded?: boolean
  starred?: boolean
  expiresAt?: number
  reply?: { id: string; name: string; text: string }
  reactions?: { emoji: string; count: number; mine: boolean }[]
  poll?: { many: boolean; voters: number; choices: { text: string; votes: number; mine: boolean }[] }
  preview?: string // one line for lists and quotes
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
  typingIds?: string[] // in a Crew: who
  unreadCount?: number
  mentioned?: boolean
  pins?: { id: string; text: string }[]
  timer?: number // seconds new messages last, 0 for ever
  crew?: CrewSummary
  pinned?: boolean
  archived?: boolean
  muted?: boolean // one-to-one; a Crew keeps its own
}

export type CrewRole = 'owner' | 'admin' | 'member'

export interface CrewSummary {
  name: string
  photo?: string
  role: CrewRole
  muted: boolean
  members: number
  canSend: boolean
  createdAt: number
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
