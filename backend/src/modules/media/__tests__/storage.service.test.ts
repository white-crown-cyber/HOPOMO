import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createUploadTicket, deliveryUrls, isOwnedMediaUrl } from '../services/storage.service.js'

beforeEach(() => {
  vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'demo')
  vi.stubEnv('CLOUDINARY_API_KEY', 'key')
  vi.stubEnv('CLOUDINARY_API_SECRET', 'test-secret')
})
afterEach(() => vi.unstubAllEnvs())

describe('media storage', () => {
  it('signs an upload into the account folder without exposing the secret', () => {
    const ticket = createUploadTicket('u1', 'photo', 1_700_000_000_000)!
    const expected = createHash('sha1')
      .update('allowed_formats=jpg,png,webp&folder=hopomo/u1&timestamp=1700000000test-secret')
      .digest('hex')
    expect(ticket.url).toBe('https://api.cloudinary.com/v1_1/demo/image/upload')
    expect(ticket.fields.signature).toBe(expected)
    expect(JSON.stringify(ticket)).not.toContain('test-secret')
  })

  it('gives no ticket when storage is not configured', () => {
    vi.stubEnv('CLOUDINARY_API_SECRET', '')
    expect(createUploadTicket('u1', 'video')).toBeNull()
  })

  it('accepts only the author\'s own file of the right type', () => {
    const own = 'https://res.cloudinary.com/demo/image/upload/v12/hopomo/u1/a.jpg'
    expect(isOwnedMediaUrl(own, 'u1', 'photo')).toBe(true)
    expect(isOwnedMediaUrl(own, 'u2', 'photo')).toBe(false)
    expect(isOwnedMediaUrl(own, 'u1', 'video')).toBe(false)
    expect(isOwnedMediaUrl('https://example.com/hopomo/u1/a.jpg', 'u1', 'photo')).toBe(false)
    expect(isOwnedMediaUrl('https://res.cloudinary.com/demo/image/upload/hopomo/u1/../u2/a.jpg', 'u1', 'photo')).toBe(false)
  })

  it('builds a playable video address and a poster', () => {
    const url = 'https://res.cloudinary.com/demo/video/upload/v1/hopomo/u1/clip.mov'
    expect(deliveryUrls(url, 'video')).toEqual({
      mediaUrl: 'https://res.cloudinary.com/demo/video/upload/q_auto,vc_h264/v1/hopomo/u1/clip.mp4',
      posterUrl: 'https://res.cloudinary.com/demo/video/upload/so_0,q_auto/v1/hopomo/u1/clip.jpg',
    })
  })
})
