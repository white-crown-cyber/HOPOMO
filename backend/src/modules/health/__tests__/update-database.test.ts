// An older database gets what it is missing, keeps its rows, and running again changes nothing.
import { readdirSync, readFileSync, rmSync } from 'node:fs'
import { afterAll, describe, expect, it, vi } from 'vitest'

vi.mock('../../../config/database.js', async () => {
  const { createClient } = await import('@libsql/client')
  const { rmSync } = await import('node:fs')
  rmSync('update-test.db', { force: true })
  return { client: createClient({ url: 'file:update-test.db' }) }
})

import * as database from '../../../config/database.js'
import { updateLocalDatabase } from '../../../config/update-local-database.js'

afterAll(() => rmSync('update-test.db', { force: true }))

const client = () => (database as unknown as { client: { executeMultiple: (sql: string) => Promise<void>; execute: (sql: string) => Promise<{ rows: Record<string, unknown>[] }> } }).client

describe('local database update', () => {
  it('adds only what is missing', async () => {
    for (const name of readdirSync('drizzle').filter((f) => f.endsWith('.sql') && f < '0011').sort()) await client().executeMultiple(readFileSync(`drizzle/${name}`, 'utf8'))
    await client().executeMultiple(`insert into messages (id, sender_id, recipient_id, text, created_at) select 'm', 'k', 'k', 'hello', 1 where 0;
      insert into users (id, username, display_name, created_at, updated_at) values ('k','keep','Keep',1,1);`)
    expect(await updateLocalDatabase('file:update-test.db')).toBeGreaterThan(0)
    await client().execute('select media_url, media_kind from messages')
    await client().execute('select parent_id from post_comments')
    await client().execute('select * from stories')
    expect((await client().execute('select username from users')).rows).toHaveLength(1)
    expect(await updateLocalDatabase('file:update-test.db')).toBe(0)
  })

  it('never touches an online database', async () => {
    expect(await updateLocalDatabase('libsql://example.turso.io')).toBe(0)
  })
})
