import {
  sqliteTable,
  text,
  integer,
  uniqueIndex,
  index,
  real,
  primaryKey,
} from 'drizzle-orm/sqlite-core'

export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    username: text('username').notNull(),
    displayName: text('display_name').notNull(),
    email: text('email'),
    phoneNumber: text('phone_number'),
    avatarUrl: text('avatar_url'),
    bio: text('bio'),
    bannerUrl: text('banner_url'),
    location: text('location'),
    // A private Signature: only approved followers see its posts.
    isPrivate: integer('is_private').default(0), // 0 or 1. Nullable on purpose: drizzle-kit push refuses a NOT NULL column whose default is 0

    messageFrom: text('message_from'), // 'bonded' or empty for everyone
    commentFrom: text('comment_from'), // the same, for comments on my posts
    activityOff: text('activity_off'), // kinds of activity not wanted, comma separated

    emailVerifiedAt: integer('email_verified_at', {
      mode: 'timestamp_ms',
    }),

    phoneVerifiedAt: integer('phone_verified_at', {
      mode: 'timestamp_ms',
    }),

    // Moderation. Both stay empty for ordinary accounts.
    role: text('role', { enum: ['admin'] }),
    suspendedAt: integer('suspended_at', { mode: 'timestamp_ms' }),

    createdAt: integer('created_at', {
      mode: 'timestamp_ms',
    }).notNull(),

    updatedAt: integer('updated_at', {
      mode: 'timestamp_ms',
    }).notNull(),
  },
  (table) => [
    uniqueIndex('users_username_idx').on(table.username),
    uniqueIndex('users_email_idx').on(table.email),
    uniqueIndex('users_phone_idx').on(table.phoneNumber),
  ],
)

export const authAccounts = sqliteTable(
  'auth_accounts',
  {
    id: text('id').primaryKey(),

    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    provider: text('provider').notNull(),
    providerAccountId: text('provider_account_id').notNull(),
    passwordHash: text('password_hash'),

    createdAt: integer('created_at', {
      mode: 'timestamp_ms',
    }).notNull(),
  },
  (table) => [
    uniqueIndex('auth_provider_account_idx').on(
      table.provider,
      table.providerAccountId,
    ),
    index('auth_user_idx').on(table.userId),
  ],
)

export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),

    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    tokenHash: text('token_hash').notNull().unique(),

    device: text('device'), // "Chrome on Android", to tell sign-ins apart

    expiresAt: integer('expires_at', {
      mode: 'timestamp_ms',
    }).notNull(),

    createdAt: integer('created_at', {
      mode: 'timestamp_ms',
    }).notNull(),
  },
  (table) => [
    index('sessions_user_idx').on(table.userId),
  ],
)

export const verificationCodes = sqliteTable(
  'verification_codes',
  {
    id: text('id').primaryKey(),

    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    purpose: text('purpose').notNull(),
    codeHash: text('code_hash').notNull(),

    expiresAt: integer('expires_at', {
      mode: 'timestamp_ms',
    }).notNull(),

    attempts: integer('attempts').notNull().default(0),

    usedAt: integer('used_at', {
      mode: 'timestamp_ms',
    }),

    createdAt: integer('created_at', {
      mode: 'timestamp_ms',
    }).notNull(),
  },
  (table) => [
    index('verification_user_purpose_idx').on(
      table.userId,
      table.purpose,
    ),
    index('verification_expiry_idx').on(table.expiresAt),
  ],
)

export const posts = sqliteTable(
  'posts',
  {
    id: text('id').primaryKey(),

    authorId: text('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    kind: text('kind', { enum: ['text', 'photo', 'video'] }).notNull(),

    // Explicit publishing destination
    destination: text('destination', { enum: ['snips', 'home'] }).notNull().default('snips'),

    text: text('text').notNull().default(''),

    mediaUrl: text('media_url'),
    posterUrl: text('poster_url'),

    visibility: text('visibility', { enum: ['public', 'followers', 'private'] }).notNull().default('public'),

    // Video-specific fields
    videoDurationSec: real('video_duration_sec'),
    videoAspectRatio: real('video_aspect_ratio'),

    moreMedia: text('more_media'), // the photos after the first one, as a JSON list

    // Set when a moderator takes the post down. The row stays, so it can be put back.
    removedAt: integer('removed_at', { mode: 'timestamp_ms' }),

    createdAt: integer('created_at', {
      mode: 'timestamp_ms',
    }).notNull(),

    updatedAt: integer('updated_at', {
      mode: 'timestamp_ms',
    }).notNull(),
  },
  (table) => [
    index('posts_author_idx').on(table.authorId),
    index('posts_created_idx').on(table.createdAt),
    index('posts_kind_idx').on(table.kind),
    index('posts_destination_idx').on(table.destination),
  ],
)

export const postLikes = sqliteTable(
  'post_likes',
  {
    postId: text('post_id').notNull().references(() => posts.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('post_likes_post_user_idx').on(table.postId, table.userId),
    index('post_likes_user_idx').on(table.userId),
  ],
)

export const follows = sqliteTable(
  'follows',
  {
    followerId: text('follower_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    followeeId: text('followee_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('follows_pair_idx').on(table.followerId, table.followeeId),
    index('follows_followee_idx').on(table.followeeId),
  ],
)

// Waiting for a private Signature to say yes.
export const followRequests = sqliteTable(
  'follow_requests',
  {
    requesterId: text('requester_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    targetId: text('target_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('follow_requests_pair_idx').on(table.requesterId, table.targetId),
    index('follow_requests_target_idx').on(table.targetId),
  ],
)

export const postComments = sqliteTable(
  'post_comments',
  {
    id: text('id').primaryKey(),
    postId: text('post_id').notNull().references(() => posts.id, { onDelete: 'cascade' }),
    authorId: text('author_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    parentId: text('parent_id'), // set on a reply: the comment it answers
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [index('post_comments_post_idx').on(table.postId, table.createdAt)],
)

export const postSaves = sqliteTable(
  'post_saves',
  {
    postId: text('post_id').notNull().references(() => posts.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('post_saves_post_user_idx').on(table.postId, table.userId),
    index('post_saves_user_idx').on(table.userId),
  ],
)

export const postReposts = sqliteTable(
  'post_reposts',
  {
    postId: text('post_id').notNull().references(() => posts.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    note: text('note'), // a few words from the person reposting
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('post_reposts_post_user_idx').on(table.postId, table.userId),
    index('post_reposts_user_idx').on(table.userId),
  ],
)

// Who opened whose Signature, most recent time only.
export const signatureVisits = sqliteTable(
  'signature_visits',
  {
    ownerId: text('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    visitorId: text('visitor_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    visitedAt: integer('visited_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [uniqueIndex('signature_visits_pair_idx').on(table.ownerId, table.visitorId)],
)

export const messages = sqliteTable(
  'messages',
  {
    id: text('id').primaryKey(),
    senderId: text('sender_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    recipientId: text('recipient_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    text: text('text').notNull().default(''),
    postId: text('post_id').references(() => posts.id, { onDelete: 'set null' }),
    mediaUrl: text('media_url'), // a photo, video, file or voice message
    mediaKind: text('media_kind', { enum: ['photo', 'voice', 'video', 'file', 'poll', 'event'] }),
    // Set for a Crew message. recipientId then repeats senderId: it must name an account.
    crewId: text('crew_id'),
    replyTo: text('reply_to'),
    forwarded: integer('forwarded', { mode: 'boolean' }),
    fileName: text('file_name'),
    poll: text('poll'), // JSON: the choices and whether several may be picked
    editedAt: integer('edited_at', { mode: 'timestamp_ms' }),
    deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }), // deleted for everyone
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }), // a disappearing message
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    receivedAt: integer('received_at', { mode: 'timestamp_ms' }),
    seenAt: integer('seen_at', { mode: 'timestamp_ms' }),
  },
  (table) => [
    index('messages_sender_idx').on(table.senderId, table.createdAt),
    index('messages_recipient_idx').on(table.recipientId, table.createdAt),
    index('messages_crew_idx').on(table.crewId, table.createdAt),
  ],
)

// What I decided about a message request from someone.
export const messageRequests = sqliteTable(
  'message_requests',
  {
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    otherId: text('other_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    accepted: integer('accepted', { mode: 'boolean' }).notNull(),
  },
  (table) => [uniqueIndex('message_requests_pair_idx').on(table.userId, table.otherId)],
)

// Who I blocked. It works both ways: neither of us sees the other.
export const blocks = sqliteTable(
  'blocks',
  {
    blockerId: text('blocker_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    blockedId: text('blocked_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('blocks_pair_idx').on(table.blockerId, table.blockedId),
    index('blocks_blocked_idx').on(table.blockedId),
  ],
)

// Complaints, kept for the owner to read (npm run reports).
export const reports = sqliteTable(
  'reports',
  {
    id: text('id').primaryKey(),
    reporterId: text('reporter_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    targetType: text('target_type', { enum: ['post', 'user', 'comment', 'story', 'message', 'crew'] }).notNull(),
    targetId: text('target_id').notNull(),
    aboutId: text('about_id'), // whose it was
    snapshot: text('snapshot'), // what was reported, kept even if it is later deleted
    reason: text('reason').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    resolvedAt: integer('resolved_at', { mode: 'timestamp_ms' }),
    resolution: text('resolution'),
  },
  (table) => [uniqueIndex('reports_once_idx').on(table.reporterId, table.targetType, table.targetId)],
)

export const commentLikes = sqliteTable(
  'comment_likes',
  {
    commentId: text('comment_id').notNull().references(() => postComments.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [uniqueIndex('comment_likes_pair_idx').on(table.commentId, table.userId)],
)

// Gone after 24 hours.
export const stories = sqliteTable(
  'stories',
  {
    id: text('id').primaryKey(),
    authorId: text('author_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['photo', 'video'] }).notNull(),
    mediaUrl: text('media_url').notNull(),
    posterUrl: text('poster_url'),
    audience: text('audience', { enum: ['followers', 'bonded'] }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [index('stories_author_idx').on(table.authorId, table.createdAt)],
)

export const storyViews = sqliteTable(
  'story_views',
  {
    storyId: text('story_id').notNull().references(() => stories.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [uniqueIndex('story_views_pair_idx').on(table.storyId, table.userId)],
)

// Every action a moderator takes. No links to other tables: the record outlives what it is about.
export const moderationLog = sqliteTable('moderation_log', {
  id: text('id').primaryKey(),
  adminId: text('admin_id').notNull(),
  action: text('action').notNull(),
  targetType: text('target_type', { enum: ['post', 'user', 'comment', 'story', 'message', 'crew'] }).notNull(),
  targetId: text('target_id').notNull(),
  note: text('note').notNull().default(''),
  snapshot: text('snapshot').notNull().default(''), // what it looked like at the time
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
})

// Posts someone marked "Not interested": left out of their feed.
export const hiddenPosts = sqliteTable(
  'hidden_posts',
  {
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    postId: text('post_id').notNull().references(() => posts.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.postId] })],
)

// Activity Center entries already read, so it is the same on every device.
export const readNotes = sqliteTable(
  'read_notes',
  {
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    noteId: text('note_id').notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.noteId] })],
)

// Crews: group conversations.
export const crews = sqliteTable('crews', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  photoUrl: text('photo_url'),
  inviteCode: text('invite_code').notNull().unique(),
  whoSends: text('who_sends', { enum: ['all', 'admins'] }).notNull().default('all'),
  whoEdits: text('who_edits', { enum: ['all', 'admins'] }).notNull().default('admins'),
  whoAdds: text('who_adds', { enum: ['all', 'admins'] }).notNull().default('admins'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
})

export const crewMembers = sqliteTable(
  'crew_members',
  {
    crewId: text('crew_id').notNull(),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['owner', 'admin', 'member'] }).notNull(),
    muted: integer('muted', { mode: 'boolean' }).notNull(),
    joinedAt: integer('joined_at', { mode: 'timestamp_ms' }).notNull(),
    receivedAt: integer('received_at', { mode: 'timestamp_ms' }),
    readAt: integer('read_at', { mode: 'timestamp_ms' }),
  },
  (table) => [primaryKey({ columns: [table.crewId, table.userId] }), index('crew_members_user_idx').on(table.userId)],
)

export const messageReactions = sqliteTable(
  'message_reactions',
  { messageId: text('message_id').notNull(), userId: text('user_id').notNull(), emoji: text('emoji').notNull() },
  (table) => [primaryKey({ columns: [table.messageId, table.userId] })],
)

// "Delete for me".
export const messageHidden = sqliteTable(
  'message_hidden',
  { userId: text('user_id').notNull(), messageId: text('message_id').notNull() },
  (table) => [primaryKey({ columns: [table.userId, table.messageId] })],
)

export const messageStars = sqliteTable(
  'message_stars',
  { userId: text('user_id').notNull(), messageId: text('message_id').notNull(), createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull() },
  (table) => [primaryKey({ columns: [table.userId, table.messageId] })],
)

// chatKey names a conversation the same way for everyone in it.
export const messagePins = sqliteTable(
  'message_pins',
  { chatKey: text('chat_key').notNull(), messageId: text('message_id').notNull(), pinnedAt: integer('pinned_at', { mode: 'timestamp_ms' }).notNull() },
  (table) => [primaryKey({ columns: [table.chatKey, table.messageId] })],
)

// How long new messages of a conversation last.
export const chatTimers = sqliteTable('chat_timers', { chatKey: text('chat_key').primaryKey(), seconds: integer('seconds').notNull() })

export const pollVotes = sqliteTable(
  'poll_votes',
  { messageId: text('message_id').notNull(), userId: text('user_id').notNull(), choice: integer('choice').notNull() },
  (table) => [primaryKey({ columns: [table.messageId, table.userId, table.choice] })],
)

// How one person keeps a conversation in their list.
export const chatPrefs = sqliteTable(
  'chat_prefs',
  {
    userId: text('user_id').notNull(),
    chatId: text('chat_id').notNull(),
    pinned: integer('pinned', { mode: 'boolean' }),
    archived: integer('archived', { mode: 'boolean' }),
    muted: integer('muted', { mode: 'boolean' }),
  },
  (table) => [primaryKey({ columns: [table.userId, table.chatId] })],
)

// A browser that asked for notifications. It only gets them while its sign-in is still valid.
export const pushSubscriptions = sqliteTable(
  'push_subscriptions',
  {
    endpoint: text('endpoint').primaryKey(),
    userId: text('user_id').notNull(),
    sessionId: text('session_id').notNull(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    preview: integer('preview', { mode: 'boolean' }).notNull(), // show the words of messages and comments
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [index('push_subscriptions_user_idx').on(table.userId)],
)

// Two people who may call each other. user_a sorts before user_b; without "accepted" it is still only asked.
export const callPermissions = sqliteTable(
  'call_permissions',
  {
    userA: text('user_a').notNull(),
    userB: text('user_b').notNull(),
    requestedBy: text('requested_by').notNull(),
    accepted: integer('accepted', { mode: 'boolean' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userA, table.userB] })],
)

// One row per person who watched a video, so a count means people.
export const postViews = sqliteTable(
  'post_views',
  { postId: text('post_id').notNull(), userId: text('user_id').notNull() },
  (table) => [primaryKey({ columns: [table.postId, table.userId] })],
)
