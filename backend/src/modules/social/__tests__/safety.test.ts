// Blocking, reporting and account deletion, against a database built from all the real migrations.
import { readdirSync, readFileSync, rmSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('../../../config/database.js', async () => {
  const { createClient } = await import('@libsql/client')
  const { drizzle } = await import('drizzle-orm/libsql')
  // A file, because batches lose an in-memory database. Removed first in case an earlier run stopped early.
  const { rmSync } = await import('node:fs')
  rmSync('safety-test.db', { force: true })
  const client = createClient({ url: 'file:safety-test.db' })
  return { db: drizzle(client), client }
})

import * as database from '../../../config/database.js'
import { deleteAccount, revokeAllSessions } from '../../auth/services/account.service.js'
import { getPostsFeed } from '../../posts/services/posts.service.js'
import { getChats, sendMessage } from '../../relay/services/relay.service.js'
import { addReport, listBlocked, setBlock } from '../services/safety.service.js'
import { addComment, getPerson, listComments, searchPeople, setFollow, setLike } from '../services/social.service.js'

const client = () => (database as unknown as { client: { executeMultiple: (sql: string) => Promise<void>; execute: (sql: string) => Promise<{ rows: Record<string, unknown>[] }> } }).client
const count = async (table: string) => Number((await client().execute(`select count(*) as n from ${table}`)).rows[0].n)

beforeAll(async () => {
  vi.stubEnv('CLOUDINARY_CLOUD_NAME', '')
  for (const file of readdirSync('drizzle').filter((f) => f.endsWith('.sql')).sort()) {
    await client().executeMultiple(readFileSync(`drizzle/${file}`, 'utf8'))
  }
  await client().executeMultiple(`
    insert into users (id, username, display_name, email_verified_at, created_at, updated_at) values ('a','anna','Anna',1,1,1), ('b','bela','Bela',1,1,1);
    insert into posts (id, author_id, kind, destination, text, visibility, created_at, updated_at) values
      ('pa','a','text','home','from a','public',1,1), ('pb','b','text','home','from b','public',2,2);
    insert into sessions (id, user_id, token_hash, expires_at, created_at) values ('s1','a','h1',9999999999999,1), ('s2','a','h2',9999999999999,1), ('s3','b','h3',9999999999999,1);
  `)
})

afterAll(() => rmSync('safety-test.db', { force: true }))

const feed = async (who: string) => (await getPostsFeed({ viewerId: who })).posts.map((p) => p.id)

describe('safety', () => {
  it('reports a post or a person, once each, never your own', async () => {
    expect(await addReport('a', 'post', 'pb', ' spam ')).toBe(true)
    expect(await addReport('a', 'post', 'pb', 'scam')).toBe(true)
    expect(await addReport('a', 'user', 'b', 'rude')).toBe(true)
    expect(await addReport('a', 'post', 'pa', 'mine')).toBe(false)
    expect(await addReport('a', 'user', 'a', 'me')).toBe(false)
    expect(await addReport('a', 'user', 'b', '  ')).toBe(false)
    expect(await count('reports')).toBe(2)
  })

  it('blocking hides both people from each other and ends follows', async () => {
    await setFollow('a', 'b', true)
    await setFollow('b', 'a', true)
    await sendMessage('b', 'a', 'hello', undefined)
    await addComment('b', 'pa', 'hi')
    expect(await setBlock('a', 'b', true)).toBe(true)
    expect(await count('follows')).toBe(0)
    expect(await feed('a')).toEqual(['pa'])
    expect(await feed('b')).toEqual(['pb'])
    expect((await getChats('a')).chats).toEqual([])
    expect(await sendMessage('b', 'a', 'again', undefined)).toBeNull()
    expect(await setFollow('b', 'a', true)).toBeNull()
    expect(await setLike('b', 'pa', true)).toBe(false)
    expect((await listComments('a', 'pa')).comments).toEqual([])
    expect(await searchPeople('b', 'anna')).toEqual([])
    expect(await getPerson('b', 'a')).toBeNull()
    expect(await getPerson('a', 'b')).toMatchObject({ blockedByMe: true })
    expect((await listBlocked('a')).map((p) => p.id)).toEqual(['b'])
    await setBlock('a', 'b', false)
    expect(await feed('b')).toEqual(['pb', 'pa'])
  })

  it('signs out every device of one account only', async () => {
    await revokeAllSessions('a')
    expect(await count('sessions')).toBe(1)
  })

  it('deletes everything of one account, and only with the right confirmation', async () => {
    await setLike('b', 'pa', true)
    await setBlock('b', 'a', true)
    expect(await deleteAccount('a', 'wrong')).toBe('wrong')
    expect(await deleteAccount('a', '@Anna')).toBe('deleted')
    for (const table of ['post_likes', 'post_comments', 'messages', 'follows', 'blocks', 'reports']) expect(await count(table)).toBe(0)
    expect(await count('users')).toBe(1)
    expect(await feed('b')).toEqual(['pb'])
  })
})
