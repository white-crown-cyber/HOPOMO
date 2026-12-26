// Who may see a post. Every place that reads or reacts to a post goes through this.
import { and, eq, ne, or, sql } from 'drizzle-orm'
import { db } from '../../../config/database.js'
import { follows, posts, users } from '../../../db/schema.js'

export const VISIBILITIES = ['public', 'followers', 'private'] as const
export type Visibility = (typeof VISIBILITIES)[number]

export const isVisibility = (value: unknown): value is Visibility => VISIBILITIES.includes(value as Visibility)

// For queries that join posts with their author (users).
export const visibleTo = (viewerId: string) => or(
  eq(posts.authorId, viewerId),
  and(
    ne(posts.visibility, 'private'),
    or(
      and(eq(posts.visibility, 'public'), sql`coalesce(${users.isPrivate}, 0) = 0`),
      sql`exists (select 1 from ${follows} where ${follows.followerId} = ${viewerId} and ${follows.followeeId} = ${posts.authorId})`,
    ),
  ),
)

export async function canSeePost(viewerId: string, postId: string): Promise<boolean> {
  const [row] = await db.select({ id: posts.id }).from(posts).innerJoin(users, eq(posts.authorId, users.id))
    .where(and(eq(posts.id, postId), visibleTo(viewerId))).limit(1)
  return !!row
}
