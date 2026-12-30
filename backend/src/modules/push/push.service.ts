import { createECDH, createHmac } from 'node:crypto'
import { and, eq, gt, inArray } from 'drizzle-orm'
import { sendNotification } from 'web-push'
import { db } from '../../config/database.js'
import { pushSubscriptions, sessions } from '../../db/schema.js'
import { hashSessionToken } from '../auth/services/session.service.js'

// The server's signing keys come from AUTH_SECRET, so there is nothing extra to set up.
export function pushKeys() {
  const secret = process.env.AUTH_SECRET
  if (!secret) throw new Error('AUTH_SECRET is missing')
  const privateKey = createHmac('sha256', secret).update('hopomo-web-push').digest()
  const ecdh = createECDH('prime256v1')
  ecdh.setPrivateKey(privateKey)
  return { publicKey: ecdh.getPublicKey().toString('base64url'), privateKey: privateKey.toString('base64url') }
}

// The server posts to this address, so only the browsers' own push services are accepted.
const PUSH_HOSTS = ['fcm.googleapis.com', 'push.services.mozilla.com', 'notify.windows.com', 'push.apple.com']
export function isPushAddress(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 1000) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.port && PUSH_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))
  } catch {
    return false
  }
}

const key = (value: unknown) => (typeof value === 'string' && /^[A-Za-z0-9_+/=-]{16,200}$/.test(value) ? value : null)

export async function subscribe(userId: string, token: string, input: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown }; preview?: unknown }): Promise<boolean> {
  const p256dh = key(input.keys?.p256dh)
  const auth = key(input.keys?.auth)
  if (!isPushAddress(input.endpoint) || !p256dh || !auth) return false
  const [session] = await db.select({ id: sessions.id }).from(sessions).where(eq(sessions.tokenHash, hashSessionToken(token))).limit(1)
  if (!session) return false
  const row = { userId, sessionId: session.id, p256dh, auth, preview: input.preview !== false }
  await db.insert(pushSubscriptions).values({ endpoint: input.endpoint, ...row, createdAt: new Date() })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: row })
  return true
}

export async function unsubscribe(userId: string, endpoint: unknown): Promise<void> {
  if (typeof endpoint !== 'string') return
  await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)))
}

export type Note = { title: string; body: string; url: string; tag: string; private?: string; ring?: boolean } // "private" replaces the body when previews are off

export async function send(userIds: string[], note: Note): Promise<void> {
  if (!userIds.length) return
  const rows = await db.select({ sub: pushSubscriptions }).from(pushSubscriptions)
    .innerJoin(sessions, and(eq(sessions.id, pushSubscriptions.sessionId), eq(sessions.userId, pushSubscriptions.userId)))
    .where(and(inArray(pushSubscriptions.userId, userIds), gt(sessions.expiresAt, new Date())))
  if (!rows.length) return
  const { publicKey, privateKey } = pushKeys()
  await Promise.all(rows.map(async ({ sub }) => {
    const body = !sub.preview && note.private ? note.private : note.body
    try {
      await sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify({ title: note.title, body: body.slice(0, 140), url: note.url, tag: note.tag, ring: note.ring }),
        { vapidDetails: { subject: 'mailto:hopomo.official@gmail.com', publicKey, privateKey }, TTL: note.ring ? 30 : 24 * 60 * 60, urgency: 'high', timeout: 10_000 },
      )
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode
      // The browser dropped this subscription.
      if (status === 404 || status === 410) await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, sub.endpoint))
      else console.error('Notification not delivered:', status ?? (error as Error).message)
    }
  }))
}
