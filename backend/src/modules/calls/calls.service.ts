// Voice calls between two people who both agreed to them. The sound goes straight between the two devices;
// the server only passes on how to reach each other. Calls in progress are kept in memory: one server.
import { randomBytes } from 'node:crypto'
import { and, eq, or } from 'drizzle-orm'
import { db } from '../../config/database.js'
import { callPermissions, follows, users } from '../../db/schema.js'
import { send } from '../push/push.service.js'
import { changed } from '../relay/services/live.js'
import { isBlockedEitherWay } from '../social/services/safety.service.js'

export const RING_MS = 40_000
const RING_EVERY = 5_000
const LOST_MS = 20_000 // no sign of a device for this long ends the call
const MAX_DESCRIPTION = 20_000

const pair = (a: string, b: string) => (a < b ? { userA: a, userB: b } : { userA: b, userB: a })
const wherePair = (a: string, b: string) => and(eq(callPermissions.userA, pair(a, b).userA), eq(callPermissions.userB, pair(a, b).userB))

// "off" means I turned calls off myself.
export type Permission = 'none' | 'sent' | 'received' | 'allowed' | 'off'

// Turning calls off is remembered, so being Bonded does not switch them on again.
const OFF = 'off:'

// Bonded: both follow each other.
async function bonded(a: string, b: string) {
  const rows = await db.select({ from: follows.followerId }).from(follows)
    .where(or(and(eq(follows.followerId, a), eq(follows.followeeId, b)), and(eq(follows.followerId, b), eq(follows.followeeId, a))))
  return new Set(rows.map((r) => r.from)).size === 2
}

export async function permission(me: string, other: string): Promise<Permission> {
  if (me === other || (await isBlockedEitherWay(me, other))) return 'none'
  const [row] = await db.select().from(callPermissions).where(wherePair(me, other)).limit(1)
  if (!row) return (await bonded(me, other)) ? 'allowed' : 'none'
  if (row.requestedBy.startsWith(OFF)) return row.requestedBy === OFF + me ? 'off' : 'none'
  return row.accepted ? 'allowed' : row.requestedBy === me ? 'sent' : 'received'
}

const nameOf = async (id: string) => (await db.select({ name: users.displayName }).from(users).where(eq(users.id, id)).limit(1))[0]?.name

const notify = (to: string, note: Parameters<typeof send>[1]) => void send([to], note).catch((error) => console.error('Notification failed:', error))

export async function setPermission(me: string, other: string, action: unknown): Promise<Permission | null> {
  if (me === other || !(await nameOf(other)) || (await isBlockedEitherWay(me, other))) return null
  const now = await permission(me, other)
  if (action === 'off') {
    const off = { requestedBy: OFF + me, accepted: false, createdAt: new Date() }
    await db.insert(callPermissions).values({ ...pair(me, other), ...off })
      .onConflictDoUpdate({ target: [callPermissions.userA, callPermissions.userB], set: off })
    for (const call of [...calls.values()]) if (isPair(call, me, other)) finish(call)
  } else if (action === 'allow' && now === 'received') {
    await db.update(callPermissions).set({ accepted: true }).where(wherePair(me, other))
    notify(other, { title: (await nameOf(me))!, body: 'Voice calls are now on. You can call each other.', url: `/relay/${me}`, tag: `calls:${me}` })
  } else if (action === 'request' && now === 'off' && (await bonded(me, other))) {
    await db.delete(callPermissions).where(wherePair(me, other)) // back on, as for every Bonded pair
  } else if (action === 'request' && (now === 'none' || now === 'off')) {
    const ask = { requestedBy: me, accepted: null, createdAt: new Date() }
    await db.insert(callPermissions).values({ ...pair(me, other), ...ask })
      .onConflictDoUpdate({ target: [callPermissions.userA, callPermissions.userB], set: ask })
    notify(other, { title: (await nameOf(me))!, body: 'Wants to allow voice calls with you.', url: `/relay/${me}`, tag: `calls:${me}` })
  } else {
    return null
  }
  changed(other)
  changed(me)
  return permission(me, other)
}

type Call = {
  id: string; from: string; to: string; fromName: string; toName: string
  offer: string; answer?: string; started: number; seen: Record<string, number>; ringer?: NodeJS.Timeout
}
const calls = new Map<string, Call>()

const isPair = (call: Call, a: string, b: string) => (call.from === a && call.to === b) || (call.from === b && call.to === a)

function finish(call: Call, missed = false) {
  if (!calls.delete(call.id)) return
  clearInterval(call.ringer)
  // Replaces the ringing notification, so it does not look like the call is still going.
  if (!call.answer) notify(call.to, { title: call.fromName, body: missed ? 'Missed voice call' : 'Voice call ended', url: `/relay/${call.from}`, tag: `call:${call.from}` })
  changed(call.from)
  changed(call.to)
}

// Calls nobody answered, or whose devices went away.
function sweep() {
  const now = Date.now()
  for (const call of [...calls.values()]) {
    if (!call.answer && now - call.started > RING_MS) finish(call, true)
    else if (now - call.seen[call.from] > LOST_MS || (call.answer && now - call.seen[call.to] > LOST_MS)) finish(call)
  }
}

const description = (value: unknown) => (typeof value === 'string' && value.startsWith('v=0') && value.length <= MAX_DESCRIPTION ? value : null)

export async function startCall(me: string, other: string, offer: unknown): Promise<{ id: string } | 'busy' | 'refused'> {
  const sdp = description(offer)
  if (!sdp || (await permission(me, other)) !== 'allowed') return 'refused'
  const [fromName, toName] = await Promise.all([nameOf(me), nameOf(other)])
  if (!fromName || !toName) return 'refused'
  sweep()
  if ([...calls.values()].some((c) => [c.from, c.to].some((id) => id === me || id === other))) return 'busy'
  const now = Date.now()
  const call: Call = { id: randomBytes(16).toString('hex'), from: me, to: other, fromName, toName, offer: sdp, started: now, seen: { [me]: now } }
  calls.set(call.id, call)
  // A browser cannot ring by itself while it is closed, so the notification is repeated.
  const ring = () => notify(call.to, { title: fromName, body: 'Incoming voice call. Tap to answer.', url: `/relay/${me}`, tag: `call:${me}`, ring: true })
  ring()
  call.ringer = setInterval(() => { sweep(); if (calls.has(call.id) && !call.answer) ring() }, RING_EVERY)
  call.ringer.unref()
  changed(other)
  return { id: call.id }
}

// What a device needs to know about my call. "held" is the call that device is taking part in.
export function myCall(me: string, held?: unknown) {
  sweep()
  const call = [...calls.values()].find((c) => c.from === me || c.to === me)
  if (!call) return null
  if (held === call.id) call.seen[me] = Date.now()
  const outgoing = call.from === me
  return {
    id: call.id, outgoing, answered: !!call.answer,
    peerId: outgoing ? call.to : call.from, peerName: outgoing ? call.toName : call.fromName,
    offer: outgoing || call.answer ? undefined : call.offer,
    answer: outgoing ? call.answer : undefined,
  }
}

export function answerCall(me: string, id: string, answer: unknown): boolean {
  sweep()
  const call = calls.get(id)
  const sdp = description(answer)
  if (!call || call.to !== me || call.answer || !sdp) return false
  call.answer = sdp
  call.seen[me] = Date.now()
  clearInterval(call.ringer)
  call.ringer = setInterval(sweep, RING_EVERY)
  call.ringer.unref()
  changed(call.from)
  changed(me) // my other devices stop ringing
  return true
}

export function endCall(me: string, id: string) {
  const call = calls.get(id)
  if (call && (call.from === me || call.to === me)) finish(call)
}

// The public servers only tell a device its own address. A relay (TURN) is used when one is set up,
// for networks where two devices cannot reach each other directly.
export function iceServers() {
  const servers: { urls: string | string[]; username?: string; credential?: string }[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }]
  const { TURN_URLS, TURN_USERNAME, TURN_CREDENTIAL } = process.env
  if (TURN_URLS && TURN_USERNAME && TURN_CREDENTIAL) servers.push({ urls: TURN_URLS.split(',').map((u) => u.trim()), username: TURN_USERNAME, credential: TURN_CREDENTIAL })
  return servers
}
