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
import { answerFollowRequest, removeFollower, setPrivate, addComment, getActivity, getMyCircle, getPerson, listComments, listFollows, recordVisit, searchPeople, setFollow, setLike, setRepost, setSave } from '../services/social.service.js'

beforeAll(async () => {
  const client = (database as unknown as { client: { executeMultiple: (sql: string) => Promise<void> } }).client
  await client.executeMultiple(`
    create table users (id text primary key, username text, display_name text, email text, phone_number text, avatar_url text, bio text, banner_url text, location text, is_private integer default 0, email_verified_at integer, phone_verified_at integer, created_at integer, updated_at integer);
    create table posts (id text primary key, author_id text, visibility text default 'public', created_at integer);
    ${readFileSync('drizzle/0005_social.sql', 'utf8')}
    ${readFileSync('drizzle/0006_signature_visits.sql', 'utf8')}
    ${readFileSync('drizzle/0009_saves_reposts.sql', 'utf8')}
    ${readFileSync('drizzle/0010_repost_note.sql', 'utf8')}
    alter table post_comments add parent_id text;
    create table comment_likes (comment_id text, user_id text, created_at integer, unique(comment_id, user_id));
${readFileSync('drizzle/0011_safety.sql', 'utf8')}
    alter table users add role text;
    alter table posts add text text default '';
    alter table users add suspended_at integer;
    alter table users add message_from text;
    alter table users add comment_from text;
    alter table users add activity_off text;
    create table hidden_posts (user_id text, post_id text, created_at integer, primary key (user_id, post_id));
    create table read_notes (user_id text, note_id text, primary key (user_id, note_id));
    alter table posts add removed_at integer;
    alter table posts add more_media text;
    create table post_views (post_id text not null, user_id text not null, primary key (post_id, user_id));
    create table follow_requests (requester_id text, target_id text, created_at integer, unique(requester_id, target_id));
    insert into users (id, username, display_name, email, created_at, updated_at) values ('a','a','A','a@example.com',1,1), ('b','b','B','b@example.com',1,1);
    insert into posts (id, author_id) values ('p', 'b');
    update users set email_verified_at = 1;
  `)
})

describe('follows, likes and comments', () => {
  it('follows once, shows both sides, and never follows yourself', async () => {
    expect(await setFollow('a', 'b', true)).toBe('following')
    expect(await setFollow('a', 'b', true)).toBe('following')
    expect(await setFollow('a', 'a', true)).toBeNull()
    expect(await getPerson('b', 'a')).toMatchObject({ following: 1, followers: 0, followsMe: true, followedByMe: false })
    expect((await getMyCircle('b')).followerCount).toBe(1)
    expect((await listFollows('b', 'b', 'followers'))!.map((p) => p.id)).toEqual(['a'])
    expect((await listFollows('a', 'a', 'following'))!.map((p) => p.id)).toEqual(['b'])
    expect(await listFollows('a', 'a', 'followers')).toEqual([])
  })

  it('never sends the email address', async () => {
    expect(JSON.stringify(await getMyCircle('a'))).not.toContain('@example.com')
  })

  it('likes and comments only on real posts', async () => {
    expect(await setLike('a', 'p', true)).toBe(true)
    expect(await setLike('a', 'missing', true)).toBe(false)
    expect(await addComment('a', 'p', '   ')).toBeNull()
    expect(await addComment('a', 'p', 'hi')).toMatchObject({ text: 'hi' })
    expect((await listComments('a', 'p')).comments).toHaveLength(1)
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

describe('private Signature and post privacy', () => {
  it('asks first, lets only approved followers in, and can remove them', async () => {
    await setFollow('a', 'b', false)
    expect(await setPrivate('b', true)).toBe(true)
    expect(await setLike('a', 'p', true)).toBe(false)
    expect((await listComments('a', 'p')).comments).toEqual([])
    expect(await listFollows('a', 'b', 'followers')).toBeNull()
    expect(await setFollow('a', 'b', true)).toBe('requested')
    expect(await getPerson('a', 'b')).toMatchObject({ isPrivate: true, requestedByMe: true, followedByMe: false })
    expect((await getActivity('b')).requests).toEqual(['a'])
    // The one who asked cannot approve their own request.
    expect(await answerFollowRequest('a', 'b', true)).toBe(false)
    expect(await answerFollowRequest('b', 'a', true)).toBe(true)
    expect(await setLike('a', 'p', true)).toBe(true)
    await removeFollower('b', 'a')
    expect(await setLike('a', 'p', true)).toBe(false)
  })

  it('lets waiting people in when the account turns public', async () => {
    expect(await setFollow('a', 'b', true)).toBe('requested')
    await setPrivate('b', false)
    expect(await getPerson('a', 'b')).toMatchObject({ followedByMe: true, requestedByMe: false })
  })
})

describe('saves and reposts', () => {
  it('takes each once, only for posts that exist and can be seen', async () => {
    for (const set of [setSave, setRepost]) {
      expect(await set('a', 'p', true)).toBe(true)
      expect(await set('a', 'p', true)).toBe(true)
      expect(await set('a', 'missing', true)).toBe(false)
      expect(await set('a', 'p', false)).toBe(true)
    }
  })
})
