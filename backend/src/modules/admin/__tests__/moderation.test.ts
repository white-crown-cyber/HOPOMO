// Upload checks and moderation, against a real database file. Cloudinary is faked.
import { readdirSync, readFileSync, rmSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../config/database.js', async () => {
  const { createClient } = await import('@libsql/client')
  const { drizzle } = await import('drizzle-orm/libsql')
  const { rmSync } = await import('node:fs')
  rmSync('moderation-test.db', { force: true })
  const client = createClient({ url: 'file:moderation-test.db' })
  return { client, db: drizzle(client) }
})

import * as database from '../../../config/database.js'
import { dump, restore } from '../../../scripts/backup.js'
import { checkUpload } from '../../media/services/storage.service.js'
import { createPost, getPostById } from '../../posts/services/posts.service.js'
import { addReport } from '../../social/services/safety.service.js'
import { searchPeople } from '../../social/services/social.service.js'
import { requireVerified } from '../../auth/middleware/auth.middleware.js'
import { requireAdmin } from '../routes/admin.routes.js'
import { actOnReport, listLog, listReports } from '../services/admin.service.js'

const client = () => (database as unknown as { client: import('@libsql/client').Client }).client
const url = 'https://res.cloudinary.com/demo/video/upload/v1/hopomo/b/v.mp4'
const cloud = vi.fn()
const answers = (info: unknown, ok = true) => cloud.mockResolvedValue({ ok, status: ok ? 200 : 500, json: async () => info })

beforeAll(async () => {
  for (const name of readdirSync('drizzle').filter((f) => f.endsWith('.sql')).sort()) await client().executeMultiple(readFileSync(`drizzle/${name}`, 'utf8'))
  await client().executeMultiple(`
    insert into users (id, username, display_name, role, email_verified_at, created_at, updated_at) values ('a','anna','Anna','admin',1,1,1), ('b','bela','Bela',null,1,1,1), ('c','chad','Chad',null,1,1,1);
    insert into posts (id, author_id, kind, destination, text, visibility, created_at, updated_at) values ('p1','b','text','home','it''s bad','public',1,1);
  `)
})
beforeEach(() => {
  vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'demo')
  vi.stubEnv('CLOUDINARY_API_KEY', 'key')
  vi.stubEnv('CLOUDINARY_API_SECRET', 'secret')
  cloud.mockReset()
  vi.stubGlobal('fetch', cloud)
})
afterAll(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); rmSync('moderation-test.db', { force: true }) })

const guard = (run: typeof requireVerified, user: unknown) => {
  const response = { status: vi.fn().mockReturnThis(), json: vi.fn() }
  const next = vi.fn()
  run({ user } as never, response as never, next)
  return next.mock.calls.length ? 200 : response.status.mock.calls[0][0]
}

describe('who may come in', () => {
  it('stops an account whose email is not verified', () => {
    expect(guard(requireVerified, { emailVerifiedAt: null })).toBe(403)
    expect(guard(requireVerified, { emailVerifiedAt: new Date() })).toBe(200)
  })
  it('hides the admin pages from everyone else', () => {
    expect(guard(requireAdmin, { role: null })).toBe(404)
    expect(guard(requireAdmin, { role: 'admin' })).toBe(200)
  })
})

describe('upload checks', () => {
  const video = () => createPost({ authorId: 'b', kind: 'video', destination: 'home', text: 'v', mediaUrl: url })

  it('refuses and removes a video that is too long, even when the app says nothing about it', async () => {
    answers({ bytes: 1000, duration: 900 })
    expect(await video()).toMatchObject({ success: false })
    expect(cloud.mock.calls.some(([address]) => String(address).endsWith('/video/destroy'))).toBe(true)
  })
  it('refuses a file that is too large', async () => {
    answers({ bytes: 120 * 1024 * 1024, duration: 5 })
    expect(await video()).toMatchObject({ success: false })
  })
  it('saves nothing when the file cannot be checked', async () => {
    answers({}, false)
    expect(await checkUpload(url, 'video')).toMatchObject({ ok: false })
    answers({ bytes: 1000 })
    expect(await checkUpload(url, 'video')).toMatchObject({ ok: false })
  })
  it('keeps the length Cloudinary measured', async () => {
    answers({ bytes: 1000, duration: 12.5 })
    expect((await video()).post?.videoDurationSec).toBe(12.5)
  })
})

describe('moderation', () => {
  it('takes a post down, records why, and can put it back', async () => {
    await addReport('c', 'post', 'p1', 'spam')
    const [report] = await listReports(false)
    expect(await actOnReport('a', report.id, 'remove', ' ')).toBe('Write the reason first.')
    expect(await actOnReport('a', report.id, 'remove', 'spam link')).toBeUndefined()
    expect((await getPostById('p1', 'c')).success).toBe(false)
    expect((await getPostById('p1', 'b')).success).toBe(false)
    expect(await listReports(false)).toHaveLength(0)
    expect((await listLog())[0]).toMatchObject({ action: 'remove', note: 'spam link', admin: 'anna' })
    await actOnReport('a', report.id, 'restore', '')
    expect((await getPostById('p1', 'c')).success).toBe(true)
  })

  it('suspends and restores an account, but never an admin', async () => {
    await addReport('c', 'user', 'b', 'abuse')
    await addReport('c', 'user', 'a', 'no reason')
    const open = await listReports(false)
    const bela = open.find((r) => r.about?.id === 'b')!
    await client().execute(`insert into sessions (id, user_id, token_hash, expires_at, created_at) values ('s','b','h',9999999999999,1)`)
    expect(await actOnReport('a', bela.id, 'suspend', 'abuse')).toBeUndefined()
    expect((await client().execute(`select 1 from sessions where user_id = 'b'`)).rows).toHaveLength(0)
    expect(await searchPeople('c', 'bel')).toHaveLength(0)
    expect((await getPostById('p1', 'c')).success).toBe(false)
    expect(await actOnReport('a', bela.id, 'unsuspend', '')).toBeUndefined()
    expect(await searchPeople('c', 'bel')).toHaveLength(1)
    expect(await actOnReport('a', open.find((r) => r.about?.id === 'a')!.id, 'suspend', 'x')).toBe('An admin account cannot be suspended.')
  })
})

describe('backup', () => {
  it('puts everything back into an empty database, and never over accounts', async () => {
    const sql = await dump(client())
    expect(await restore(client(), sql)).toBe(false)
    const { createClient } = await import('@libsql/client')
    rmSync('moderation-copy.db', { force: true })
    const copy = createClient({ url: 'file:moderation-copy.db' })
    expect(await restore(copy, sql)).toBe(true)
    expect((await copy.execute(`select text from posts where id = 'p1'`)).rows[0].text).toBe("it's bad")
    expect((await copy.execute('select count(*) as n from users')).rows[0].n).toBe(3)
    copy.close()
    rmSync('moderation-copy.db', { force: true })
  })
})
