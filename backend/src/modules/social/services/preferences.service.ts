// Who may message me or comment on my posts, and which activity I want to hear about.
import { and, eq } from 'drizzle-orm'
import { db } from '../../../config/database.js'
import { follows, readNotes, users } from '../../../db/schema.js'

export const ACTIVITY_KINDS = ['follow', 'like', 'comment', 'mention', 'repost'] as const
export type ActivityKind = (typeof ACTIVITY_KINDS)[number]

export async function getPreferences(me: string) {
  const [row] = await db.select({ messageFrom: users.messageFrom, commentFrom: users.commentFrom, activityOff: users.activityOff })
    .from(users).where(eq(users.id, me)).limit(1)
  return {
    messageFrom: row?.messageFrom === 'bonded' ? 'bonded' as const : 'everyone' as const,
    commentFrom: row?.commentFrom === 'bonded' ? 'bonded' as const : 'everyone' as const,
    activityOff: ACTIVITY_KINDS.filter((k) => row?.activityOff?.split(',').includes(k)),
  }
}

export async function setPreferences(me: string, input: { messageFrom?: unknown; commentFrom?: unknown; activityOff?: unknown }): Promise<boolean> {
  const set: Partial<typeof users.$inferInsert> = {}
  for (const key of ['messageFrom', 'commentFrom'] as const) {
    if (input[key] === undefined) continue
    if (input[key] !== 'everyone' && input[key] !== 'bonded') return false
    set[key] = input[key] === 'bonded' ? 'bonded' : null
  }
  if (input.activityOff !== undefined) {
    if (!Array.isArray(input.activityOff)) return false
    set.activityOff = ACTIVITY_KINDS.filter((k) => (input.activityOff as unknown[]).includes(k)).join(',') || null
  }
  if (Object.keys(set).length) await db.update(users).set(set).where(eq(users.id, me))
  return true
}

const follows1 = async (from: string, to: string) =>
  !!(await db.select({ id: follows.followerId }).from(follows).where(and(eq(follows.followerId, from), eq(follows.followeeId, to))).limit(1)).length

/** False when "owner" only takes this from Bonded people and "from" is not one. */
export async function allows(owner: string, from: string, what: 'messageFrom' | 'commentFrom'): Promise<boolean> {
  if (owner === from) return true
  const [row] = await db.select({ messageFrom: users.messageFrom, commentFrom: users.commentFrom }).from(users).where(eq(users.id, owner)).limit(1)
  return row?.[what] !== 'bonded' || ((await follows1(owner, from)) && (await follows1(from, owner)))
}

export async function markRead(me: string, ids: unknown): Promise<boolean> {
  if (!Array.isArray(ids)) return false
  const rows = ids.filter((id): id is string => typeof id === 'string' && id.length <= 100).slice(0, 100).map((noteId) => ({ userId: me, noteId }))
  if (rows.length) await db.insert(readNotes).values(rows).onConflictDoNothing()
  return true
}
