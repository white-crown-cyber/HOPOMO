// Crews: making them, who is in them and who looks after them.
// Owner: everything. Admin: members and settings. Member: taking part.
import { randomBytes } from 'node:crypto'
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { db } from '../../../config/database.js'
import { chatTimers, crewMembers, crews, follows, messagePins, messages, users } from '../../../db/schema.js'
import { checkUpload, deliveryUrls, isOwnedMediaUrl } from '../../media/services/storage.service.js'
import { hiddenFrom, isBlockedEitherWay } from '../../social/services/safety.service.js'
import { toPerson } from '../../social/services/social.service.js'
import { eraseMessages, membership, type CrewRow, type MemberRow } from './chat.js'
import { changed } from './live.js'

export const MAX_MEMBERS = 256
export const MAX_CREWS = 50
export const MAX_NAME = 50
export const MAX_DESCRIPTION = 300

const code = () => randomBytes(12).toString('base64url')
const clean = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const membersOf = (crewId: string) => db.select().from(crewMembers).where(eq(crewMembers.crewId, crewId)).orderBy(asc(crewMembers.joinedAt))
const one = (crewId: string, userId: string) => and(eq(crewMembers.crewId, crewId), eq(crewMembers.userId, userId))

async function tellCrew(crewId: string, also: string[] = []) {
  for (const id of new Set([...(await membersOf(crewId)).map((m) => m.userId), ...also])) changed(id)
}

// A line in the conversation such as "Rahim added Karim".
async function note(crewId: string, actor: string, text: string) {
  await db.insert(messages).values({ id: randomBytes(16).toString('hex'), senderId: actor, recipientId: actor, crewId, text, mediaKind: 'event', createdAt: new Date() })
}

const nameOf = async (id: string) => (await db.select({ name: users.displayName }).from(users).where(eq(users.id, id)).limit(1))[0]?.name ?? 'someone'

async function photoFrom(me: string, raw: unknown): Promise<string | null | undefined> {
  if (raw === null) return null
  if (typeof raw !== 'string') return undefined
  if (!isOwnedMediaUrl(raw, me, 'photo') || !(await checkUpload(raw, 'photo')).ok) return undefined
  return deliveryUrls(raw, 'photo').mediaUrl
}

// Only people who follow me or have written to me can be put in a Crew directly. Others get the invite link.
export async function addable(me: string): Promise<Set<string>> {
  const [followers, wrote] = await Promise.all([
    db.select({ id: follows.followerId }).from(follows).where(eq(follows.followeeId, me)),
    db.selectDistinct({ id: messages.senderId }).from(messages).where(and(eq(messages.recipientId, me), sql`${messages.crewId} is null`)),
  ])
  const hidden = await hiddenFrom(me)
  return new Set([...followers, ...wrote].map((r) => r.id).filter((id) => id !== me && !hidden.has(id)))
}

export async function candidates(me: string) {
  const ids = [...(await addable(me))].slice(0, 500)
  return ids.length ? (await db.select().from(users).where(inArray(users.id, ids))).map(toPerson) : []
}

async function hasRoom(userId: string) {
  const [row] = await db.select({ n: sql<number>`count(*)` }).from(crewMembers).where(eq(crewMembers.userId, userId))
  return (row?.n ?? 0) < MAX_CREWS
}

const newMember = (crewId: string, userId: string, role: MemberRow['role']) => ({ crewId, userId, role, muted: false, joinedAt: new Date(), readAt: null, receivedAt: null })

export async function createCrew(me: string, body: { name?: unknown; description?: unknown; photo?: unknown; members?: unknown }): Promise<string | null> {
  const name = clean(body.name, MAX_NAME)
  if (!name || !(await hasRoom(me))) return null
  const id = `crew-${randomBytes(16).toString('hex')}`
  const photo = body.photo === undefined ? null : await photoFrom(me, body.photo)
  if (photo === undefined) return null
  await db.insert(crews).values({ id, name, description: clean(body.description, MAX_DESCRIPTION), photoUrl: photo, inviteCode: code(), createdAt: new Date() })
  await db.insert(crewMembers).values(newMember(id, me, 'owner'))
  await note(id, me, 'created this Crew')
  await addMembers(me, id, body.members)
  await tellCrew(id)
  return id
}

export async function addMembers(me: string, crewId: string, raw: unknown): Promise<number> {
  const mine = await membership(me, crewId)
  if (!mine || !Array.isArray(raw) || (mine.crew.whoAdds === 'admins' && mine.member.role === 'member')) return 0
  const allowed = await addable(me)
  const current = new Set((await membersOf(crewId)).map((m) => m.userId))
  const added: string[] = []
  for (const id of new Set(raw)) {
    if (current.size >= MAX_MEMBERS) break
    if (typeof id !== 'string' || current.has(id) || !allowed.has(id) || !(await hasRoom(id))) continue
    await db.insert(crewMembers).values(newMember(crewId, id, 'member'))
    current.add(id)
    added.push(id)
  }
  if (added.length) {
    const names = await Promise.all(added.slice(0, 3).map(nameOf))
    await note(crewId, me, `added ${names.join(', ')}${added.length > 3 ? ` and ${added.length - 3} more` : ''}`)
    await tellCrew(crewId)
  }
  return added.length
}

export async function crewInfo(me: string, crewId: string) {
  const mine = await membership(me, crewId)
  if (!mine) return null
  const { crew, member } = mine
  const rows = await db.select({ member: crewMembers, user: users }).from(crewMembers).innerJoin(users, eq(users.id, crewMembers.userId))
    .where(eq(crewMembers.crewId, crewId)).orderBy(asc(crewMembers.joinedAt))
  const rank = { owner: 0, admin: 1, member: 2 }
  const mayInvite = crew.whoAdds === 'all' || member.role !== 'member'
  return {
    id: crew.id,
    name: crew.name,
    description: crew.description,
    photo: crew.photoUrl ?? undefined,
    createdAt: crew.createdAt.getTime(),
    role: member.role,
    muted: member.muted,
    whoSends: crew.whoSends,
    whoEdits: crew.whoEdits,
    whoAdds: crew.whoAdds,
    canEdit: crew.whoEdits === 'all' || member.role !== 'member',
    canAdd: mayInvite,
    inviteCode: mayInvite ? crew.inviteCode : undefined,
    members: rows.sort((a, b) => rank[a.member.role] - rank[b.member.role]).map((r) => ({ ...toPerson(r.user), role: r.member.role, readAt: r.member.readAt?.getTime() ?? 0 })),
  }
}

export async function updateCrew(me: string, crewId: string, body: Record<string, unknown>): Promise<boolean> {
  const mine = await membership(me, crewId)
  if (!mine) return false
  const { crew, member } = mine
  const admin = member.role !== 'member'
  const next: Partial<CrewRow> = {}
  if (crew.whoEdits === 'all' || admin) {
    const name = clean(body.name, MAX_NAME)
    if (name && name !== crew.name) next.name = name
    if (typeof body.description === 'string') next.description = clean(body.description, MAX_DESCRIPTION)
    if (body.photo !== undefined) {
      const photo = await photoFrom(me, body.photo)
      if (photo === undefined) return false
      next.photoUrl = photo
    }
  }
  if (admin) {
    for (const key of ['whoSends', 'whoEdits', 'whoAdds'] as const) if (body[key] === 'all' || body[key] === 'admins') next[key] = body[key]
  }
  if (!Object.keys(next).length) return false
  await db.update(crews).set(next).where(eq(crews.id, crewId))
  if (next.name) await note(crewId, me, `named the Crew "${next.name}"`)
  else if (next.photoUrl !== undefined) await note(crewId, me, 'changed the Crew photo')
  else if (next.description !== undefined) await note(crewId, me, 'changed the description')
  else await note(crewId, me, 'changed the Crew settings')
  await tellCrew(crewId)
  return true
}

export async function setMuted(me: string, crewId: string, muted: boolean) {
  if (!(await membership(me, crewId))) return false
  await db.update(crewMembers).set({ muted }).where(one(crewId, me))
  changed(me)
  return true
}

export async function resetInvite(me: string, crewId: string) {
  const mine = await membership(me, crewId)
  if (!mine || mine.member.role === 'member') return false
  await db.update(crews).set({ inviteCode: code() }).where(eq(crews.id, crewId))
  return true
}

const byCode = async (raw: unknown) => (typeof raw === 'string' && raw ? (await db.select().from(crews).where(eq(crews.inviteCode, raw)).limit(1))[0] : undefined)

export async function invitePreview(me: string, raw: unknown) {
  const crew = await byCode(raw)
  if (!crew) return null
  const members = await membersOf(crew.id)
  return { id: crew.id, name: crew.name, description: crew.description, photo: crew.photoUrl ?? undefined, members: members.length, joined: members.some((m) => m.userId === me) }
}

export async function joinByCode(me: string, raw: unknown): Promise<string | null> {
  const crew = await byCode(raw)
  if (!crew) return null
  const members = await membersOf(crew.id)
  if (members.some((m) => m.userId === me)) return crew.id
  // Not when the owner and I have blocked each other.
  const owner = members.find((m) => m.role === 'owner')
  if (members.length >= MAX_MEMBERS || !(await hasRoom(me)) || (owner && (await isBlockedEitherWay(me, owner.userId)))) return null
  await db.insert(crewMembers).values(newMember(crew.id, me, 'member'))
  await note(crew.id, me, 'joined with the invite link')
  await tellCrew(crew.id)
  return crew.id
}

export async function setRole(me: string, crewId: string, userId: string, role: unknown): Promise<boolean> {
  const mine = await membership(me, crewId)
  const theirs = await membership(userId, crewId)
  if (!mine || !theirs || me === userId) return false
  if (role === 'owner') {
    // Handing over: only the owner can, and becomes an admin.
    if (mine.member.role !== 'owner') return false
    await db.batch([
      db.update(crewMembers).set({ role: 'owner' }).where(one(crewId, userId)),
      db.update(crewMembers).set({ role: 'admin' }).where(one(crewId, me)),
    ])
    await note(crewId, me, `made ${await nameOf(userId)} the owner`)
  } else if (role === 'admin' || role === 'member') {
    if (theirs.member.role === 'owner' || mine.member.role === 'member') return false
    // Only the owner takes the admin role away.
    if (role === 'member' && mine.member.role !== 'owner') return false
    await db.update(crewMembers).set({ role }).where(one(crewId, userId))
    await note(crewId, me, role === 'admin' ? `made ${await nameOf(userId)} an admin` : `removed ${await nameOf(userId)} as admin`)
  } else return false
  await tellCrew(crewId)
  return true
}

export async function removeMember(me: string, crewId: string, userId: string): Promise<boolean> {
  const mine = await membership(me, crewId)
  const theirs = await membership(userId, crewId)
  if (!mine || !theirs || me === userId || mine.member.role === 'member') return false
  // Admins cannot remove the owner or each other.
  if (theirs.member.role === 'owner' || (theirs.member.role === 'admin' && mine.member.role !== 'owner')) return false
  await db.delete(crewMembers).where(one(crewId, userId))
  await note(crewId, me, `removed ${await nameOf(userId)}`)
  await tellCrew(crewId, [userId])
  return true
}

export async function deleteCrew(crewId: string) {
  const members = (await membersOf(crewId)).map((m) => m.userId)
  const rows = await db.select({ id: messages.id }).from(messages).where(eq(messages.crewId, crewId))
  await eraseMessages(rows.map((r) => r.id))
  await db.batch([
    db.delete(crewMembers).where(eq(crewMembers.crewId, crewId)),
    db.delete(messagePins).where(eq(messagePins.chatKey, `c:${crewId}`)),
    db.delete(chatTimers).where(eq(chatTimers.chatKey, `c:${crewId}`)),
    db.delete(crews).where(eq(crews.id, crewId)),
  ])
  for (const id of members) changed(id)
}

// The owner deleting a Crew for everyone.
export async function closeCrew(me: string, crewId: string) {
  const mine = await membership(me, crewId)
  if (mine?.member.role !== 'owner') return false
  await deleteCrew(crewId)
  return true
}

// When the owner goes, the longest-standing admin (or member) takes over. An empty Crew is removed.
export async function leaveCrew(me: string, crewId: string): Promise<boolean> {
  const mine = await membership(me, crewId)
  if (!mine) return false
  const rest = (await membersOf(crewId)).filter((m) => m.userId !== me)
  if (!rest.length) { await deleteCrew(crewId); return true }
  await note(crewId, me, 'left')
  await db.delete(crewMembers).where(one(crewId, me))
  if (mine.member.role === 'owner') {
    const heir = rest.find((m) => m.role === 'admin') ?? rest[0]
    await db.update(crewMembers).set({ role: 'owner' }).where(one(crewId, heir.userId))
  }
  await tellCrew(crewId, [me])
  return true
}

export async function leaveAllCrews(userId: string) {
  const mine = await db.select({ id: crewMembers.crewId }).from(crewMembers).where(eq(crewMembers.userId, userId))
  for (const { id } of mine) await leaveCrew(userId, id)
}
