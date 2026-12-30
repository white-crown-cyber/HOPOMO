import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('../../../config/database.js', async () => {
  const { createClient } = await import('@libsql/client')
  const { drizzle } = await import('drizzle-orm/libsql')
  const client = createClient({ url: ':memory:' })
  return { db: drizzle(client), client }
})

import * as database from '../../../config/database.js'
import { answerRequest, getChats, markSeen, sendMessage } from '../services/relay.service.js'

beforeAll(async () => {
  const client = (database as unknown as { client: { executeMultiple: (sql: string) => Promise<void> } }).client
  await client.executeMultiple(`
    create table users (id text primary key, username text, display_name text, email text, phone_number text, avatar_url text, bio text, banner_url text, location text, is_private integer default 0, email_verified_at integer, phone_verified_at integer, created_at integer, updated_at integer);
    create table posts (id text primary key, author_id text, visibility text);
    create table follows (follower_id text, followee_id text, created_at integer);
    ${readFileSync('drizzle/0007_relay.sql', 'utf8')}
    alter table messages add media_url text;
    alter table messages add media_kind text;
    ${readFileSync('drizzle/0011_safety.sql', 'utf8')}
    alter table users add role text;
    alter table users add suspended_at integer;
    alter table users add message_from text;
    alter table users add comment_from text;
    alter table users add activity_off text;
    create table hidden_posts (user_id text, post_id text, created_at integer, primary key (user_id, post_id));
    create table read_notes (user_id text, note_id text, primary key (user_id, note_id));
    alter table posts add removed_at integer;
    alter table posts add more_media text;
    create table post_views (post_id text not null, user_id text not null, primary key (post_id, user_id));
    ${readFileSync('drizzle/0016_crews.sql', 'utf8')}
    ${readFileSync('drizzle/0017_chat_prefs.sql', 'utf8')}
    ${readFileSync('drizzle/0018_push.sql', 'utf8')}
    insert into users (id, username, display_name, created_at, updated_at) values ('a','a','A',1,1), ('b','b','B',1,1), ('c','c','C',1,1);
  `)
})

const statusForA = async () => (await getChats('a')).chats[0].messages[0].status

describe('relay', () => {
  it('moves from Relaying to Received to Seen', async () => {
    expect(await sendMessage('a', 'b', ' hi ', undefined)).toMatchObject({ text: 'hi', status: 'Relaying' })
    expect(await statusForA()).toBe('Relaying')
    expect((await getChats('b')).chats[0]).toMatchObject({ userId: 'a', request: true, unread: true })
    expect(await statusForA()).toBe('Received')
    await answerRequest('b', 'a', true)
    await markSeen('b', 'a')
    expect(await statusForA()).toBe('Seen')
    expect((await getChats('b')).chats[0]).toMatchObject({ request: false, unread: false })
  })

  it('shows a conversation only to the two people in it', async () => {
    expect((await getChats('c')).chats).toEqual([])
  })

  it('hides a declined request and rejects bad messages', async () => {
    await sendMessage('c', 'b', 'hello', undefined)
    await answerRequest('b', 'c', false)
    expect((await getChats('b')).chats.map((x) => x.userId)).toEqual(['a'])
    expect(await sendMessage('a', 'a', 'me', undefined)).toBeNull()
    expect(await sendMessage('a', 'b', '  ', undefined)).toBeNull()
    expect(await sendMessage('a', 'nobody', 'x', undefined)).toBeNull()
    expect(await sendMessage('a', 'b', '', 'missing-post')).toBeNull()
  })
})
