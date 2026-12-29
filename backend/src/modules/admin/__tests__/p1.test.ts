// Pages of comments and messages, reporting them, and what stays when an account goes.
import { readdirSync, readFileSync, rmSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('../../../config/database.js', async () => {
  const { createClient } = await import('@libsql/client')
  const { drizzle } = await import('drizzle-orm/libsql')
  const { rmSync } = await import('node:fs')
  rmSync('p1-test.db', { force: true })
  const client = createClient({ url: 'file:p1-test.db' })
  return { client, db: drizzle(client) }
})

import * as database from '../../../config/database.js'
import { pictureUrl } from '../../../shared/pictures.js'
import { deleteAccount } from '../../auth/services/account.service.js'
import { updateProfile } from '../../auth/services/profile.service.js'
import { getChats, getOlder } from '../../relay/services/relay.service.js'
import { addReport } from '../../social/services/safety.service.js'
import { listComments } from '../../social/services/social.service.js'
import { actOnReport, listReports } from '../services/admin.service.js'

const client = () => (database as unknown as { client: import('@libsql/client').Client }).client
const count = async (sql: string) => Number((await client().execute(sql)).rows[0][0])

beforeAll(async () => {
  for (const name of readdirSync('drizzle').filter((f) => f.endsWith('.sql')).sort()) await client().executeMultiple(readFileSync(`drizzle/${name}`, 'utf8'))
  await client().executeMultiple(`
    insert into users (id, username, display_name, role, email_verified_at, created_at, updated_at) values ('a','anna','Anna','admin',1,1,1), ('b','bela','Bela',null,1,1,1), ('c','chad','Chad',null,1,1,1);
    insert into posts (id, author_id, kind, destination, text, visibility, created_at, updated_at) values ('p1','a','text','home','hi','public',1,1);
  `)
  for (let i = 0; i < 260; i++) await client().execute({ sql: `insert into post_comments (id, post_id, author_id, text, created_at) values (?, 'p1', 'b', ?, ?)`, args: [`k${String(i).padStart(3, '0')}`, `comment ${i}`, 1000 + Math.floor(i / 2)] })
  await client().execute(`insert into post_comments (id, post_id, author_id, text, parent_id, created_at) values ('r1','p1','c','a reply','k000',5000)`)
  for (let i = 0; i < 75; i++) await client().execute({ sql: `insert into messages (id, sender_id, recipient_id, text, created_at) values (?, ?, ?, ?, ?)`, args: [`m${String(i).padStart(2, '0')}`, i === 0 ? 'a' : 'b', i === 0 ? 'b' : 'a', `message ${i}`, 1000 + i] })
})
afterAll(() => rmSync('p1-test.db', { force: true }))

describe('pages', () => {
  it('reaches every comment, a page at a time', async () => {
    const seen: string[] = []
    let after: string | undefined
    do {
      const page = await listComments('a', 'p1', after)
      seen.push(...page.comments.map((c) => c.id))
      after = page.next
    } while (after)
    expect(seen).toHaveLength(261)
    expect(new Set(seen).size).toBe(261)
  })

  it('sends only the newest messages, and older ones when asked', async () => {
    const [chat] = (await getChats('a')).chats
    expect(chat.messages).toHaveLength(30)
    expect(chat.messages[29].text).toBe('message 74')
    // I wrote long ago, so this is still a conversation and not a request.
    expect(chat).toMatchObject({ hasOlder: true, request: false })
    const older = await getOlder('a', 'b', chat.messages[0].id)
    expect(older.messages.map((m) => m.text)).toEqual(Array.from({ length: 30 }, (_, i) => `message ${i + 15}`))
    const oldest = await getOlder('a', 'b', older.messages[0].id)
    expect(oldest).toMatchObject({ hasOlder: false })
    expect(oldest.messages).toHaveLength(15)
    expect((await getOlder('c', 'b', 'm00')).messages).toEqual([])
  })
})

describe('reports', () => {
  it('only the person who received a message can report it, and nobody reports their own', async () => {
    expect(await addReport('c', 'message', 'm01', 'bad')).toBe(false)
    expect(await addReport('b', 'message', 'm01', 'bad')).toBe(false)
    expect(await addReport('b', 'comment', 'k001', 'bad')).toBe(false)
    expect(await addReport('a', 'message', 'm01', 'bad')).toBe(true)
  })

  it('stays, with its copy, after the reported account is deleted', async () => {
    expect(await addReport('a', 'comment', 'k001', 'rude')).toBe(true)
    expect(await deleteAccount('b', 'bela')).toBe('deleted')
    const list = await listReports(false)
    expect(list).toHaveLength(2)
    expect(list.find((r) => r.type === 'comment')).toMatchObject({ copy: '@bela: comment 1', exists: false, about: undefined })
  })

  it('takes a comment down with its replies, and forgets old finished reports', async () => {
    await client().executeMultiple(`insert into post_comments (id, post_id, author_id, text, created_at) values ('r1','p1','c','nasty',6000);
      insert into post_comments (id, post_id, author_id, text, parent_id, created_at) values ('r2','p1','a','no',"r1",6001)`.replace('"r1"', "'r1'"))
    expect(await addReport('a', 'comment', 'r1', 'rude')).toBe(true)
    const report = (await listReports(false)).find((r) => r.reason === 'rude' && r.copy?.startsWith('@chad'))!
    expect(await actOnReport('a', report.id, 'remove', 'rude')).toBeUndefined()
    expect(await count(`select count(*) from post_comments where id in ('r1','r2')`)).toBe(0)
    await client().execute('update reports set resolved_at = 1 where resolved_at is not null')
    expect(await listReports(true)).toEqual([])
  })
})

describe('pictures', () => {
  it('lists carry an address, and saving it back keeps the picture', async () => {
    const data = 'data:image/jpeg;base64,AAAA'
    expect((await updateProfile('a', { username: 'anna', displayName: 'Anna', bio: '', avatarUrl: data })).success).toBe(true)
    const address = pictureUrl('a', data, new Date(5), 'avatar')!
    expect(address).toBe('/api/pictures/a/avatar?v=5')
    expect((await updateProfile('a', { username: 'anna', displayName: 'Anna', bio: '', avatarUrl: address })).success).toBe(true)
    expect(await count(`select count(*) from users where id = 'a' and avatar_url = '${data}'`)).toBe(1)
  })
})
