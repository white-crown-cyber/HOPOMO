// Runs against a real temporary database built from the schema migration for these tables.
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('../../../config/database.js', async () => {
  const { createClient } = await import('@libsql/client')
  const { drizzle } = await import('drizzle-orm/libsql')
  const client = createClient({ url: ':memory:' })
  return { db: drizzle(client), client }
})

import * as database from '../../../config/database.js'
import { addComment, getActivity, getMyCircle, getPerson, listComments, listFollows, recordVisit, searchPeople, setFollow, setLike } from '../services/social.service.js'

beforeAll(async () => {
  const client = (database as unknown as { client: { executeMultiple: (sql: string) => Promise<void> } }).client
  await client.executeMultiple(`
    create table users (id text primary key, username text, display_name text, email text, phone_number text, avatar_url text, bio text, banner_url text, location text, email_verified_at integer, phone_verified_at integer, created_at integer, updated_at integer);
    create table posts (id text primary key, author_id text);
    ${readFileSync('drizzle/0005_social.sql', 'utf8')}
    ${readFileSync('drizzle/0006_signature_visits.sql', 'utf8')}
    insert into users (id, username, display_name, email, created_at, updated_at) values ('a','a','A','a@example.com',1,1), ('b','b','B','b@example.com',1,1);
    insert into posts (id, author_id) values ('p', 'b');
    update users set email_verified_at = 1;
  `)
})

describe('follows, likes and comments', () => {
  it('follows once, shows both sides, and never follows yourself', async () => {
    expect(await setFollow('a', 'b', true)).toBe(true)
    expect(await setFollow('a', 'b', true)).toBe(true)
    expect(await setFollow('a', 'a', true)).toBe(false)
    expect(await getPerson('b', 'a')).toMatchObject({ following: 1, followers: 0, followsMe: true, followedByMe: false })
    expect((await getMyCircle('b')).followerCount).toBe(1)
    expect((await listFollows('b', 'followers')).map((p) => p.id)).toEqual(['a'])
    expect((await listFollows('a', 'following')).map((p) => p.id)).toEqual(['b'])
    expect(await listFollows('a', 'followers')).toEqual([])
  })

  it('never sends the email address', async () => {
    expect(JSON.stringify(await getMyCircle('a'))).not.toContain('@example.com')
  })

  it('likes and comments only on real posts', async () => {
    expect(await setLike('a', 'p', true)).toBe(true)
    expect(await setLike('a', 'missing', true)).toBe(false)
    expect(await addComment('a', 'p', '   ')).toBeNull()
    expect(await addComment('a', 'p', 'hi')).toMatchObject({ text: 'hi' })
    expect(await listComments('p')).toHaveLength(1)
  })

  it('finds people by name, but not me, and not by email or wildcard', async () => {
    expect((await searchPeople('a', '@B')).map((p) => p.id)).toEqual(['b'])
    expect(await searchPeople('a', 'a')).toEqual([])
    expect(await searchPeople('a', 'example.com')).toEqual([])
    expect(await searchPeople('a', '%')).toEqual([])
  })

  it('tells only the owner about activity and visits', async () => {
    expect(await recordVisit('a', 'b')).toBe(true)
    expect(await recordVisit('a', 'b')).toBe(true)
    expect(await recordVisit('b', 'b')).toBe(false)
    const mine = await getActivity('b')
    expect(mine.visitors).toHaveLength(1)
    expect(mine.notifications.map((n) => n.id.split(':')[0]).sort()).toEqual(['comment', 'follow', 'like'])
    expect((await getActivity('a')).notifications).toEqual([])
  })
})
