import {
  sqliteTable,
  text,
  integer,
  uniqueIndex,
  index,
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

    emailVerifiedAt: integer('email_verified_at', {
      mode: 'timestamp_ms',
    }),

    phoneVerifiedAt: integer('phone_verified_at', {
      mode: 'timestamp_ms',
    }),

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