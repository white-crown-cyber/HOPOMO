// Who may see a post. Every place that reads or reacts to a post goes through this.
import { and, eq, ne, or, sql } from 'drizzle-orm'
import { db } from '../../../config/database.js'
import { follows, posts, users } from '../../../db/schema.js'

export const VISIBILITIES = ['public', 'followers', 'private'] as const
export type Visibility = (typeof VISIBILITIES)[number]

export const isVisibility = (value: unknown): value is Visibility => VISIBILITIES.includes(value as Visibility)

const iFollow = (viewerId: string) => sql`exists (select 1 from ${follows} where ${follows.followerId} = ${viewerId} and ${follows.followeeId} = ${posts.authorId})`
const followsMe = (viewerId: string) => sql`exists (select 1 from ${follows} where ${follows.followerId} = ${posts.authorId} and ${follows.followeeId} = ${viewerId})`

// For queries that join posts with their author (users).
// The stored value "followers" is shown as "Bonded": both people follow each other.
export const visibleTo = (viewerId: string) => or(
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
)

export async function canSeePost(viewerId: string, postId: string): Promise<boolean> {
  const [row] = await db.select({ id: posts.id }).from(posts).innerJoin(users, eq(posts.authorId, users.id))
    .where(and(eq(posts.id, postId), visibleTo(viewerId))).limit(1)
  return !!row
}
