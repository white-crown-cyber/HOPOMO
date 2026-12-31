import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('../../../config/database.js', async () => {
  const { createClient } = await import('@libsql/client')
  const { drizzle } = await import('drizzle-orm/libsql')
  const client = createClient({ url: ':memory:' })
  return { client, db: drizzle(client) }
})
vi.mock('../../push/push.service.js', () => ({ send: vi.fn(async () => {}) }))

const { client } = await import('../../../config/database.js')
const calls = await import('../calls.service.js')

beforeAll(async () => {
  await client.executeMultiple(`
    create table users (id text primary key, display_name text, suspended_at integer);
    create table follows (follower_id text, followee_id text, created_at integer);
    create table blocks (blocker_id text, blocked_id text, created_at integer);
    ${readFileSync('drizzle/0019_calls.sql', 'utf8')}
    insert into users (id, display_name) values ('a', 'A'), ('b', 'B'), ('c', 'C');
  `)
})

describe('voice calls', () => {
  it('needs both people to agree', async () => {
    expect(await calls.startCall('a', 'b', 'v=0')).toBe('refused')
    expect(await calls.setPermission('a', 'b', 'request')).toBe('sent')
    expect(await calls.setPermission('a', 'b', 'allow')).toBeNull() // the asker cannot accept for the other
    expect(await calls.startCall('a', 'b', 'v=0')).toBe('refused')
    expect(await calls.setPermission('b', 'a', 'allow')).toBe('allowed')
  })

  it('rings, connects and ends', async () => {
    const started = (await calls.startCall('a', 'b', 'v=0 offer')) as { id: string }
    expect(calls.myCall('b')).toMatchObject({ peerName: 'A', outgoing: false, offer: 'v=0 offer' })
    expect(calls.myCall('c')).toBeNull()
    expect(calls.answerCall('c', started.id, 'v=0')).toBe(false)
    expect(calls.answerCall('b', started.id, 'v=0 answer')).toBe(true)
    expect(calls.myCall('a', started.id)).toMatchObject({ answered: true, answer: 'v=0 answer' })
    calls.endCall('c', started.id)
    expect(calls.myCall('a')).not.toBeNull()
    calls.endCall('b', started.id)
    expect(calls.myCall('a')).toBeNull()
  })

  it('stops as soon as either person turns calls off', async () => {
    await calls.startCall('a', 'b', 'v=0')
    expect(await calls.setPermission('b', 'a', 'off')).toBe('off')
    expect(calls.myCall('a')).toBeNull()
    expect(await calls.startCall('a', 'b', 'v=0')).toBe('refused')
  })

  it('lets Bonded people call without asking, until one turns calls off', async () => {
    await client.execute("insert into follows (follower_id, followee_id) values ('a', 'c')")
    expect(await calls.permission('a', 'c')).toBe('none') // one side is not Bonded
    await client.execute("insert into follows (follower_id, followee_id) values ('c', 'a')")
    expect(await calls.permission('a', 'c')).toBe('allowed')
    expect(await calls.setPermission('c', 'a', 'off')).toBe('off')
    expect(await calls.permission('a', 'c')).toBe('none')
    expect(await calls.startCall('a', 'c', 'v=0')).toBe('refused')
    expect(await calls.setPermission('c', 'a', 'request')).toBe('allowed')
  })
})
