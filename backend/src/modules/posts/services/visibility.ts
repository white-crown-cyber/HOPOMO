// Who may see a post. Every place that reads or reacts to a post goes through this.
import { and, eq, isNull, ne, or, sql, type AnyColumn } from 'drizzle-orm'
import { db } from '../../../config/database.js'
import { blocks, follows, posts, users } from '../../../db/schema.js'

export const VISIBILITIES = ['public', 'followers', 'private'] as const
export type Visibility = (typeof VISIBILITIES)[number]

export const isVisibility = (value: unknown): value is Visibility => VISIBILITIES.includes(value as Visibility)

const iFollow = (viewerId: string) => sql`exists (select 1 from ${follows} where ${follows.followerId} = ${viewerId} and ${follows.followeeId} = ${posts.authorId})`
const followsMe = (viewerId: string) => sql`exists (select 1 from ${follows} where ${follows.followerId} = ${posts.authorId} and ${follows.followeeId} = ${viewerId})`

// A suspended account is hidden from everyone until it is restored.
const notSuspended = (person: AnyColumn) => sql`not exists (select 1 from users as suspended where suspended.id = ${person} and suspended.suspended_at is not null)`

// True when neither of us has blocked the other (and the other is not suspended). "person" is the column holding the other one's id.
export const notBlocked = (viewerId: string, person: AnyColumn) => sql`${notSuspended(person)} and not exists (select 1 from ${blocks} where (${blocks.blockerId} = ${viewerId} and ${blocks.blockedId} = ${person}) or (${blocks.blockerId} = ${person} and ${blocks.blockedId} = ${viewerId}))`

// For queries that join posts with their author (users).
// The stored value "followers" is shown as "Bonded": both people follow each other.
export const visibleTo = (viewerId: string) => and(isNull(posts.removedAt), notBlocked(viewerId, posts.authorId), or(
  eq(posts.authorId, viewerId),
  and(
    ne(posts.visibility, 'private'),
    or(
      and(eq(posts.visibility, 'public'), sql`coalesce(${users.isPrivate}, 0) = 0`),
      // A private Signature shows its public posts to approved followers.
      and(eq(posts.visibility, 'public'), iFollow(viewerId)),
      and(eq(posts.visibility, 'followers'), iFollow(viewerId), followsMe(viewerId)),
    ),
  ),
))

export async function canSeePost(viewerId: string, postId: string): Promise<boolean> {
  const [row] = await db.select({ id: posts.id }).from(posts).innerJoin(users, eq(posts.authorId, users.id))
    .where(and(eq(posts.id, postId), visibleTo(viewerId))).limit(1)
  return !!row
}

// Feeds leave out what this person marked "Not interested". The post itself can still be opened.
export const notHidden = (viewerId: string) => sql`not exists (select 1 from hidden_posts where hidden_posts.user_id = ${viewerId} and hidden_posts.post_id = ${posts.id})`
