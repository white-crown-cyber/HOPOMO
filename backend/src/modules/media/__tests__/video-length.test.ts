import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkUpload } from '../services/storage.service.js'

const url = 'https://res.cloudinary.com/demo/video/upload/v1/hopomo/user1/clip.mp4'
const answer = (body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body))))

describe('video length', () => {
  process.env.CLOUDINARY_CLOUD_NAME = 'demo'
  process.env.CLOUDINARY_API_KEY = 'key'
  process.env.CLOUDINARY_API_SECRET = 'secret'
  afterEach(() => vi.unstubAllGlobals())

  it('is read from either place Cloudinary puts it', async () => {
    answer({ bytes: 1000, duration: 12 })
    expect(await checkUpload(url, 'video')).toEqual({ ok: true, seconds: 12 })
    answer({ bytes: 1000, video_metadata: { format: { duration: '12.5' } } })
    expect(await checkUpload(url, 'video')).toEqual({ ok: true, seconds: 12.5 })
  })
})
