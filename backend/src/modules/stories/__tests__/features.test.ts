// Stories, replies, comment likes and media messages, on a database built from all the real migrations.
import { readdirSync, readFileSync, rmSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('../../../config/database.js', async () => {
  const { createClient } = await import('@libsql/client')
  const { drizzle } = await import('drizzle-orm/libsql')
  const { rmSync } = await import('node:fs')
  rmSync('features-test.db', { force: true })
  const client = createClient({ url: 'file:features-test.db' })
  return { db: drizzle(client), client }
})

import * as database from '../../../config/database.js'
import { deleteAccount } from '../../auth/services/account.service.js'
import { sendMessage } from '../../relay/services/relay.service.js'
import { setBlock } from '../../social/services/safety.service.js'
import { addComment, getActivity, listComments, setCommentLike, setFollow } from '../../social/services/social.service.js'
import { addStory, deleteStory, listStories, STORY_MS, viewStory } from '../services/stories.service.js'

const client = () => (database as unknown as { client: { executeMultiple: (sql: string) => Promise<void>; execute: (sql: string) => Promise<{ rows: Record<string, unknown>[] }> } }).client
const count = async (table: string) => Number((await client().execute(`select count(*) as n from ${table}`)).rows[0].n)
const file = (user: string, type: 'image' | 'video', name: string) => `https://res.cloudinary.com/demo/${type}/upload/v1/hopomo/${user}/${name}`

beforeAll(async () => {
  vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'demo')
  vi.stubEnv('CLOUDINARY_API_KEY', 'key')
  vi.stubEnv('CLOUDINARY_API_SECRET', 'secret')
  // Nothing in this test may reach the real Cloudinary.
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ bytes: 1000, duration: 5 }) }))
  for (const name of readdirSync('drizzle').filter((f) => f.endsWith('.sql')).sort()) await client().executeMultiple(readFileSync(`drizzle/${name}`, 'utf8'))
  await client().executeMultiple(`
    insert into users (id, username, display_name, email_verified_at, created_at, updated_at) values ('a','anna','Anna',1,1,1), ('b','bela','Bela',1,1,1), ('c','chad','Chad',1,1,1);
    insert into posts (id, author_id, kind, destination, text, visibility, created_at, updated_at) values ('pc','c','text','home','x','public',1,1);
  `)
  await setFollow('b', 'a', true) // bela follows anna, anna does not follow back
})

afterAll(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); rmSync('features-test.db', { force: true }) })

const seenBy = async (who: string, now?: number) => (await listStories(who, now)).flatMap((g) => g.items)

describe('stories', () => {
  it('shows followers, or only Bonded people, and counts views for the author', async () => {
    expect(await addStory('a', 'photo', file('b', 'image', 'x.jpg'), 'followers')).toBe(false)
    expect(await addStory('a', 'photo', file('a', 'image', 'one.jpg'), 'everyone')).toBe(false)
    expect(await addStory('a', 'photo', file('a', 'image', 'one.jpg'), 'followers')).toBe(true)
    expect(await addStory('a', 'video', file('a', 'video', 'two.mp4'), 'bonded')).toBe(true)
    const [story] = await seenBy('b')
    expect(await seenBy('b')).toHaveLength(1)
    expect(await seenBy('c')).toHaveLength(0)
    expect(story.seen).toBe(false)
    expect(story.viewers).toBeUndefined()
    expect(await viewStory('c', story.id)).toBe(false)
    expect(await viewStory('b', story.id)).toBe(true)
    expect((await seenBy('b'))[0].seen).toBe(true)
    expect((await seenBy('a'))[0].viewers?.map((v) => v.id)).toEqual(['b'])
    expect(await deleteStory('b', story.id)).toBe(false)
  })

  it('disappears after a day', async () => {
    expect(await seenBy('a', Date.now() + STORY_MS + 1000)).toHaveLength(0)
    expect(await count('stories')).toBe(0)
    expect(await count('story_views')).toBe(0)
  })
})

describe('replies, comment likes and media messages', () => {
  it('keeps replies one level deep and tells the person answered', async () => {
    const first = (await addComment('a', 'pc', 'first'))!
    const reply = (await addComment('b', 'pc', 'reply', first.id))!
    const again = (await addComment('a', 'pc', 'again', reply.id))!
    expect(again.parentId).toBe(first.id)
    expect(await addComment('a', 'pc', 'bad', 'missing')).toBeNull()
    expect((await getActivity('a')).notifications.map((n) => n.text)).toContain('replied to your comment.')
    expect(await setCommentLike('b', first.id, true)).toBe(true)
    expect(await setCommentLike('b', first.id, true)).toBe(true)
    expect((await listComments('b', 'pc')).comments[0]).toMatchObject({ likes: 1, likedByMe: true })
    await setBlock('c', 'a', true)
    await setBlock('c', 'a', false)
  })

  it('sends only my own photo or voice file', async () => {
    expect(await sendMessage('a', 'b', '', undefined, file('b', 'image', 'x.jpg'), 'photo')).toBeNull()
    expect(await sendMessage('a', 'b', '', undefined, file('a', 'video', 'v.webm'), 'voice')).toMatchObject({ mediaKind: 'voice', mediaUrl: file('a', 'video', 'v.mp3') })
  })

  it('account deletion takes the new things too', async () => {
    await addStory('a', 'photo', file('a', 'image', 'three.jpg'), 'followers')
    expect(await deleteAccount('a', 'anna')).toBe('deleted')
    for (const table of ['stories', 'comment_likes', 'post_comments', 'messages']) expect(await count(table)).toBe(0)
  })
})
