import { describe, expect, it, vi } from 'vitest'
import { isPushAddress, pushKeys } from '../push.service.js'

vi.mock('../../../config/database.js', () => ({ db: {} }))

describe('notifications', () => {
  it('only posts to the browsers’ own push services', () => {
    expect(isPushAddress('https://fcm.googleapis.com/fcm/send/abc')).toBe(true)
    expect(isPushAddress('https://web.push.apple.com/abc')).toBe(true)
    for (const bad of ['http://fcm.googleapis.com/x', 'https://localhost/x', 'https://fcm.googleapis.com.evil.test/x', 'https://evilpush.apple.com/x', 'https://fcm.googleapis.com:8080/x', 5]) {
      expect(isPushAddress(bad)).toBe(false)
    }
  })

  it('makes the same signing keys from the same secret', () => {
    process.env.AUTH_SECRET = 'x'.repeat(70)
    const first = pushKeys()
    expect(pushKeys()).toEqual(first)
    expect(Buffer.from(first.publicKey, 'base64url')).toHaveLength(65)
  })
})
