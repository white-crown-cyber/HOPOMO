import { afterEach, describe, expect, it, vi } from 'vitest'
import { deleteAllMediaOf, deleteMediaFile, deliveryUrls, mediaIdFromUrl } from '../services/storage.service.js'

const video = 'https://res.cloudinary.com/demo/video/upload/v17/hopomo/user1/clip.mov'
const photo = 'https://res.cloudinary.com/demo/image/upload/v17/hopomo/user1/pic.jpg'

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('deleting files', () => {
  it('reads the file name back from the saved addresses', () => {
    expect(mediaIdFromUrl(deliveryUrls(video, 'video').mediaUrl)).toEqual({ type: 'video', id: 'hopomo/user1/clip' })
    expect(mediaIdFromUrl(deliveryUrls(photo, 'photo').mediaUrl)).toEqual({ type: 'image', id: 'hopomo/user1/pic' })
    expect(mediaIdFromUrl('https://example.com/image/upload/hopomo/user1/pic.jpg')).toBeNull()
  })

  it('asks Cloudinary only for that file or that account, and survives a failure', async () => {
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'demo')
    vi.stubEnv('CLOUDINARY_API_KEY', 'key')
    vi.stubEnv('CLOUDINARY_API_SECRET', 'secret')
    const fetch = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal('fetch', fetch)
    await deleteMediaFile(photo)
    expect(fetch.mock.calls[0][0]).toBe('https://api.cloudinary.com/v1_1/demo/image/destroy')
    expect(String(fetch.mock.calls[0][1].body)).toContain('public_id=hopomo%2Fuser1%2Fpic')
    await deleteAllMediaOf('user1')
    expect(fetch.mock.calls.slice(1).map((c) => c[0])).toEqual([
      'https://api.cloudinary.com/v1_1/demo/resources/image/upload?prefix=hopomo%2Fuser1%2F&invalidate=true',
      'https://api.cloudinary.com/v1_1/demo/resources/video/upload?prefix=hopomo%2Fuser1%2F&invalidate=true',
      'https://api.cloudinary.com/v1_1/demo/resources/raw/upload?prefix=hopomo%2Fuser1%2F&invalidate=true',
    ])
    fetch.mockRejectedValue(new Error('offline'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(deleteMediaFile(photo)).resolves.toBeUndefined()
    log.mockRestore()
  })
})
