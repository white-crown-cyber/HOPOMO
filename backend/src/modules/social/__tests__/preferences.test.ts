// Who may message or comment, activity choices, "Not interested", and changing the password.
import { readdirSync, readFileSync, rmSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('../../../config/database.js', async () => {
  const { createClient } = await import('@libsql/client')
  const { drizzle } = await import('drizzle-orm/libsql')
  const { rmSync } = await import('node:fs')
  rmSync('p2-test.db', { force: true })
  const client = createClient({ url: 'file:p2-test.db' })
  return { client, db: drizzle(client) }
})

import * as database from '../../../config/database.js'
import { hashPassword } from '../../../shared/security/password.js'
import { changePassword, deviceName, listDevices, signOutDevice } from '../../auth/services/security.service.js'
import { createSession } from '../../auth/services/session.service.js'
import { getPostsFeed } from '../../posts/services/posts.service.js'
import { sendMessage } from '../../relay/services/relay.service.js'
import { markRead, setPreferences } from '../services/preferences.service.js'
import { addComment, getActivity, hidePost, setRepost } from '../services/social.service.js'

const client = () => (database as unknown as { client: import('@libsql/client').Client }).client

beforeAll(async () => {
  for (const name of readdirSync('drizzle').filter((f) => f.endsWith('.sql')).sort()) await client().executeMultiple(readFileSync(`drizzle/${name}`, 'utf8'))
  await client().executeMultiple(`
    insert into users (id, username, display_name, email_verified_at, created_at, updated_at) values ('a','an_a','Anna',1,1,1), ('b','bela','Bela',1,1,1), ('c','chad','Chad',1,1,1);
    insert into posts (id, author_id, kind, destination, text, visibility, created_at, updated_at) values ('pa','a','text','home','mine','public',1,1), ('pb','b','text','home','hello @an_a!','public',2,2), ('pc','c','text','home','hi @anxa and @an_abc','public',3,3);
    insert into follows (follower_id, followee_id, created_at) values ('a','b',1), ('b','a',1);
  `)
})
afterAll(() => rmSync('p2-test.db', { force: true }))

describe('who may reach me', () => {
  it('takes messages and comments only from Bonded people when asked to', async () => {
    expect(await setPreferences('a', { messageFrom: 'nobody' })).toBe(false)
    expect(await setPreferences('a', { messageFrom: 'bonded', commentFrom: 'bonded' })).toBe(true)
    expect(await sendMessage('c', 'a', 'hi', undefined)).toBeNull()
    expect(await addComment('c', 'pa', 'hi')).toBeNull()
    expect(await sendMessage('b', 'a', 'hi', undefined)).not.toBeNull()
    expect(await addComment('b', 'pa', 'hi')).not.toBeNull()
    // I can still write to a stranger, and they can answer.
    expect(await sendMessage('a', 'c', 'hello', undefined)).not.toBeNull()
    expect(await sendMessage('c', 'a', 'hi back', undefined)).not.toBeNull()
  })

  it('does not double a message that is sent again', async () => {
    const key = 'a'.repeat(32)
    const first = await sendMessage('a', 'b', 'once', undefined, undefined, undefined, key)
    expect(await sendMessage('a', 'b', 'once', undefined, undefined, undefined, key)).toMatchObject({ id: first!.id })
    expect(await sendMessage('b', 'a', 'steal', undefined, undefined, undefined, key)).toBeNull()
  })
})

describe('activity', () => {
  it('tells about reposts and mentions, remembers what was read, and leaves out what is not wanted', async () => {
    await setRepost('b', 'pa', true)
    let list = (await getActivity('a')).notifications
    expect(list.filter((n) => n.text === 'mentioned you.').map((n) => n.id)).toEqual(['mention:pb'])
    expect(list.some((n) => n.id === 'repost:pa:b' && !n.read)).toBe(true)
    await markRead('a', ['repost:pa:b'])
    await setPreferences('a', { activityOff: ['mention'] })
    list = (await getActivity('a')).notifications
    expect(list.find((n) => n.id === 'repost:pa:b')?.read).toBe(true)
    expect(list.some((n) => n.text === 'mentioned you.')).toBe(false)
  })

  it('leaves a post out of the feed after "Not interested"', async () => {
    expect(await hidePost('a', 'pc')).toBe(true)
    expect((await getPostsFeed({ viewerId: 'a' })).posts.map((p) => p.id)).not.toContain('pc')
    expect((await getPostsFeed({ viewerId: 'b' })).posts.map((p) => p.id)).toContain('pc')
  })
})

describe('account security', () => {
  it('changes the password and signs out the other devices', async () => {
    await client().execute({ sql: `insert into auth_accounts (id, user_id, provider, provider_account_id, password_hash, created_at) values ('x','a','password','a',?,1)`, args: [await hashPassword('old-password')] })
    const here = await createSession('a')
    await createSession('a')
    const devices = await listDevices('a', here, 'Mozilla/5.0 (Linux; Android 14) Chrome/130')
    expect(devices).toHaveLength(2)
    expect(devices.find((d) => d.current)?.device).toBe('Chrome on Android')
    expect(await signOutDevice('a', here, devices.find((d) => d.current)!.id)).toBe(false)
    expect(await signOutDevice('b', here, devices.find((d) => !d.current)!.id)).toBe(false)
    expect(await changePassword('a', here, 'wrong', 'new-password')).toMatch(/not right/)
    expect(await changePassword('a', here, 'old-password', 'new-password')).toBeUndefined()
    expect((await listDevices('a', here, '')).map((d) => d.current)).toEqual([true])
  })

  it('names common devices', () => {
    expect(deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18 Safari/604.1')).toBe('Safari on iPhone or iPad')
    expect(deviceName(undefined)).toBe('A browser')
  })
})
