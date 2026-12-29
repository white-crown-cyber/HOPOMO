import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  insert: vi.fn(),
  select: vi.fn(),
}))

vi.mock('../../../config/database.js', () => ({
  db: {
    insert: mocks.insert,
    select: mocks.select,
  },
}))

import { createPost } from '../services/posts.service.js'

const AUTHOR = { id: 'author-1', username: 'testuser', displayName: 'Test User', avatarUrl: null }
const MEDIA = 'https://res.cloudinary.com/demo/video/upload/v1/hopomo/author-1/media.mp4'
const PHOTO = 'https://res.cloudinary.com/demo/image/upload/v1/hopomo/author-1/media.jpg'

// Drizzle insert chain: db.insert(table).values({...}) — awaited.
function insertChain() {
  const values = vi.fn().mockResolvedValue([])
  const insert = vi.fn().mockReturnValue({ values })
  return { insert, values }
}

// Drizzle select chain: db.select({...}).from(...).innerJoin(...).where(...).limit(1)
// Returns one row shaped like { post, author }.
function selectRow(overrides: Record<string, unknown> = {}) {
  const post = {
    id: 'post-1',
    authorId: AUTHOR.id,
    kind: 'video',
    destination: 'snips',
    text: 'hello',
    mediaUrl: MEDIA,
    posterUrl: MEDIA,
    videoDurationSec: 10,
    videoAspectRatio: 9 / 16,
    createdAt: new Date(2026, 0, 1),
    updatedAt: new Date(2026, 0, 1),
    ...overrides,
  }
  const row = [{ post, author: AUTHOR }]

  const limit = vi.fn().mockResolvedValue(row)
  const where = vi.fn().mockReturnValue({ limit })
  const innerJoin = vi.fn().mockReturnValue({ where })
  const from = vi.fn().mockReturnValue({ innerJoin })
  const select = vi.fn().mockReturnValue({ from })
  return { select, from, innerJoin, where, limit }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'demo')
  vi.stubEnv('CLOUDINARY_API_KEY', 'key')
  vi.stubEnv('CLOUDINARY_API_SECRET', 'test-secret')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ bytes: 1000, duration: 10 }) }))
})

describe('destination-kind validation', () => {
  it('allows video to Snips', async () => {
    const chain = insertChain()
    mocks.insert.mockImplementation(chain.insert)
    const select = selectRow({ kind: 'video', destination: 'snips' })
    mocks.select.mockImplementation(select.select)

    const result = await createPost({
      authorId: AUTHOR.id,
      kind: 'video',
      destination: 'snips',
      text: '',
      mediaUrl: MEDIA,
    })

    expect(result.success).toBe(true)
    expect(result.post?.kind).toBe('video')
    expect(result.post?.destination).toBe('snips')
    expect(chain.insert).toHaveBeenCalledTimes(1)
  })

  it('allows video to Home', async () => {
    const chain = insertChain()
    mocks.insert.mockImplementation(chain.insert)
    const select = selectRow({ kind: 'video', destination: 'home' })
    mocks.select.mockImplementation(select.select)

    const result = await createPost({
      authorId: AUTHOR.id,
      kind: 'video',
      destination: 'home',
      text: '',
      mediaUrl: MEDIA,
    })

    expect(result.success).toBe(true)
    expect(result.post?.kind).toBe('video')
    expect(result.post?.destination).toBe('home')
  })

  it('allows text to Home', async () => {
    const chain = insertChain()
    mocks.insert.mockImplementation(chain.insert)
    const select = selectRow({ kind: 'text', destination: 'home', mediaUrl: null })
    mocks.select.mockImplementation(select.select)

    const result = await createPost({
      authorId: AUTHOR.id,
      kind: 'text',
      destination: 'home',
      text: 'hello world',
    })

    expect(result.success).toBe(true)
    expect(result.post?.kind).toBe('text')
    expect(result.post?.destination).toBe('home')
  })

  it('allows photo to Home', async () => {
    const chain = insertChain()
    mocks.insert.mockImplementation(chain.insert)
    const select = selectRow({ kind: 'photo', destination: 'home' })
    mocks.select.mockImplementation(select.select)

    const result = await createPost({
      authorId: AUTHOR.id,
      kind: 'photo',
      destination: 'home',
      text: '',
      mediaUrl: PHOTO,
    })

    expect(result.success).toBe(true)
    expect(result.post?.kind).toBe('photo')
    expect(result.post?.destination).toBe('home')
  })

  it('rejects text to Snips without inserting', async () => {
    const chain = insertChain()
    mocks.insert.mockImplementation(chain.insert)
    mocks.select.mockImplementation(selectRow({ kind: 'text', destination: 'snips' }).select)

    const result = await createPost({
      authorId: AUTHOR.id,
      kind: 'text',
      destination: 'snips',
      text: 'not allowed here',
    })

    expect(result.success).toBe(false)
    expect(result.message).toContain('Only videos can be posted to Snips')
    expect(chain.insert).not.toHaveBeenCalled()
  })

  it('rejects photo to Snips without inserting', async () => {
    const chain = insertChain()
    mocks.insert.mockImplementation(chain.insert)
    mocks.select.mockImplementation(selectRow({ kind: 'photo', destination: 'snips' }).select)

    const result = await createPost({
      authorId: AUTHOR.id,
      kind: 'photo',
      destination: 'snips',
      text: '',
      mediaUrl: MEDIA,
    })

    expect(result.success).toBe(false)
    expect(result.message).toContain('Only videos can be posted to Snips')
    expect(chain.insert).not.toHaveBeenCalled()
  })

  it('still rejects an unknown post type', async () => {
    const chain = insertChain()
    mocks.insert.mockImplementation(chain.insert)

    const result = await createPost({
      authorId: AUTHOR.id,
      kind: 'audio' as never,
      destination: 'home',
      text: '',
      mediaUrl: MEDIA,
    })

    expect(result.success).toBe(false)
    expect(result.message).toBe('Invalid post type')
    expect(chain.insert).not.toHaveBeenCalled()
  })

  it('still rejects an unknown destination', async () => {
    const chain = insertChain()
    mocks.insert.mockImplementation(chain.insert)

    const result = await createPost({
      authorId: AUTHOR.id,
      kind: 'video',
      destination: 'other' as never,
      text: '',
      mediaUrl: MEDIA,
    })

    expect(result.success).toBe(false)
    expect(result.message).toBe('Invalid destination')
    expect(chain.insert).not.toHaveBeenCalled()
  })
})