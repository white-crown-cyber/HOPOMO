// Runs the real queries against a temporary database.
import { beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('../../../config/database.js', async () => {
  const { createClient } = await import('@libsql/client')
  const { drizzle } = await import('drizzle-orm/libsql')
  const client = createClient({ url: ':memory:' })
  return { db: drizzle(client), client }
})

import * as database from '../../../config/database.js'
import { deletePost, getMarkedPosts, getPostById, getPostsFeed, getRankedFeed, getUserPosts, updatePost } from '../services/posts.service.js'

beforeAll(async () => {
  const client = (database as unknown as { client: { executeMultiple: (sql: string) => Promise<void> } }).client
  await client.executeMultiple(`
    create table users (id text primary key, username text, display_name text, email text, phone_number text, avatar_url text, bio text, banner_url text, location text, is_private integer default 0, email_verified_at integer, phone_verified_at integer, created_at integer, updated_at integer);
    create table posts (id text primary key, author_id text, kind text, destination text, text text, media_url text, poster_url text, visibility text, video_duration_sec real, video_aspect_ratio real, created_at integer, updated_at integer);
    create table follows (follower_id text, followee_id text, created_at integer);
    create table post_likes (post_id text, user_id text, created_at integer);
    create table post_comments (id text, post_id text, author_id text, text text, parent_id text, created_at integer);
    create table blocks (blocker_id text, blocked_id text, created_at integer);
    create table post_saves (post_id text, user_id text, created_at integer);
    create table post_reposts (post_id text, user_id text, note text, created_at integer);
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
    insert into post_saves values ('open','other',1), ('secret','other',2);
    insert into users (id, username, display_name, created_at, updated_at) values ('me','me','Me',1,1), ('fan','fan','Fan',1,1), ('other','other','Other',1,1), ('pal','pal','Pal',1,1);
    insert into follows values ('fan','me',1), ('pal','me',1), ('me','pal',1);
    insert into post_reposts values ('open','pal','nice',1);
    insert into posts (id, author_id, kind, destination, text, visibility, created_at, updated_at) values
      ('open','me','text','home','a','public',3,3), ('followers','me','text','home','b','followers',2,2), ('secret','me','text','home','c','private',1,1);
  `)
})

const ids = async (viewerId: string) => (await getPostsFeed({ viewerId })).posts.map((p) => p.id)

describe('post privacy', () => {
  it('shows each person only what they may see', async () => {
    expect(await ids('me')).toEqual(['open', 'followers', 'secret'])
    expect(await ids('pal')).toEqual(['open', 'followers'])
    expect(await ids('fan')).toEqual(['open']) // follows me, but I do not follow back
    expect(await ids('other')).toEqual(['open'])
    expect((await getUserPosts('me', { viewerId: 'other' })).posts.map((p) => p.id)).toEqual(['open'])
    expect((await getPostById('secret', 'fan')).success).toBe(false)
  })

  it('ranks only what the person may see, page by page', async () => {
    const first = await getRankedFeed({ viewerId: 'pal', limit: 1 })
    const second = await getRankedFeed({ viewerId: 'pal', limit: 1, cursor: first.nextCursor })
    expect([...first.posts, ...second.posts].map((p) => p.id).sort()).toEqual(['followers', 'open'])
    expect(second.nextCursor).toBeUndefined()
  })

  it('names reposters only to people Bonded with them', async () => {
    expect((await getPostById('open', 'me')).post?.reposters).toEqual([{ id: 'pal', name: 'Pal', note: 'nice' }])
    expect((await getPostById('open', 'other')).post?.reposters).toEqual([])
  })

  it('lists saved posts, without the ones that became hidden', async () => {
    expect((await getMarkedPosts('other', 'saves')).map((p) => [p.id, p.savedByMe])).toEqual([['open', true]])
    expect(await getMarkedPosts('other', 'reposts')).toEqual([])
  })

  it('lets only the owner edit or delete', async () => {
    expect((await updatePost('open', 'other', { text: 'x' })).success).toBe(false)
    expect((await updatePost('open', 'me', { text: '  ' })).success).toBe(false)
    expect((await updatePost('open', 'me', { text: 'new', visibility: 'private' })).post).toMatchObject({ text: 'new', visibility: 'private' })
    expect(await ids('other')).toEqual([])
    expect((await deletePost('open', 'other')).success).toBe(false)
    expect((await deletePost('open', 'me')).success).toBe(true)
  })
})

describe('video views', () => {
  it('has a guard for posts the viewer cannot see', async () => {
    const { addView } = await import('../services/posts.service.js')
    expect(await addView('nobody', 'missing')).toBe(false)
  })
})
