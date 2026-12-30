import { readdirSync, readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('../../../config/database.js', async () => {
  const { createClient } = await import('@libsql/client')
  const { drizzle } = await import('drizzle-orm/libsql')
  const client = createClient({ url: ':memory:' })
  return { db: drizzle(client), client }
})

import * as database from '../../../config/database.js'
import { addingStatements } from '../../../config/update-local-database.js'
import * as actions from '../services/actions.service.js'
import * as crew from '../services/crew.service.js'
import { getChats, markSeen, sendMessage } from '../services/relay.service.js'

beforeAll(async () => {
  const client = (database as unknown as { client: { execute: (sql: string) => Promise<unknown> } }).client
  const folder = new URL('../../../../drizzle/', import.meta.url)
  for (const file of readdirSync(folder).filter((f) => f.endsWith('.sql')).sort()) {
    for (const statement of addingStatements(readFileSync(new URL(file, folder), 'utf8'))) await client.execute(statement)
  }
  await client.execute("insert into users (id, username, display_name, created_at, updated_at) values ('a','a','A',1,1), ('b','b','B',1,1), ('c','c','C',1,1), ('d','d','D',1,1)")
  // b and c follow a, so a may add them. d does not.
  await client.execute("insert into follows (follower_id, followee_id, created_at) values ('b','a',1), ('c','a',1)")
})

const tick = () => new Promise((r) => setTimeout(r, 5))
const crewOf = async (who: string, id: string) => (await getChats(who)).chats.find((c) => c.userId === id)
const last = async (who: string, id: string) => (await crewOf(who, id))!.messages.at(-1)!
const roles = async (id: string) => Object.fromEntries((await crew.crewInfo('a', id))!.members.map((m) => [m.id, m.role]))

let id = ''

describe('crews', () => {
  it('adds only people who may be added, and keeps outsiders out', async () => {
    id = (await crew.createCrew('a', { name: ' Friends ', members: ['b', 'c', 'd'] }))!
    expect(await roles(id)).toEqual({ a: 'owner', b: 'member', c: 'member' })
    expect(await crew.crewInfo('d', id)).toBeNull()
    expect(await sendMessage('d', id, 'hi', undefined)).toBeNull()
    expect(await crewOf('d', id)).toBeUndefined()
  })

  it('is Received and Seen only when everyone has it', async () => {
    await tick()
    await sendMessage('a', id, 'hello @b', undefined)
    expect((await last('a', id)).status).toBe('Relaying')
    expect(await crewOf('b', id)).toMatchObject({ unreadCount: 1, mentioned: true })
    expect((await last('a', id)).status).toBe('Relaying')
    await getChats('c')
    expect((await last('a', id)).status).toBe('Received')
    await markSeen('b', id)
    await markSeen('c', id)
    expect((await last('a', id)).status).toBe('Seen')
  })

  it('reacts, replies, edits and deletes with the right permissions', async () => {
    const first = (await last('b', id)).id
    expect(await actions.react('b', first, '😂')).toBe(true)
    expect(await actions.react('b', first, 'haha')).toBe(false)
    expect((await last('a', id)).reactions).toEqual([{ emoji: '😂', count: 1, mine: false }])
    expect(await actions.edit('b', first, 'changed')).toBe(false)
    expect(await actions.edit('a', first, 'changed')).toBe(true)
    await tick()
    const reply = await sendMessage('b', id, 'ok', undefined, undefined, undefined, undefined, { replyTo: first })
    expect(reply!.reply).toMatchObject({ name: 'A', text: 'changed' })
    expect(await actions.remove('c', reply!.id, true)).toBe(false)
    expect(await actions.remove('c', reply!.id, false)).toBe(true)
    expect((await crewOf('c', id))!.messages.some((m) => m.id === reply!.id)).toBe(false)
    expect(await actions.remove('a', reply!.id, true)).toBe(true) // the owner looks after the Crew
    expect((await crewOf('b', id))!.messages.find((m) => m.id === reply!.id)).toMatchObject({ deleted: true, text: '' })
    expect(await actions.react('d', first, '😂')).toBe(false)
  })

  it('pins, stars, searches, polls and forwards', async () => {
    await tick()
    const poll = (await sendMessage('a', id, 'Where?', undefined, undefined, undefined, undefined, { poll: { choices: ['Lake', 'Hill'] } }))!
    await actions.vote('b', poll.id, 0)
    await actions.vote('b', poll.id, 1)
    expect((await last('a', id)).poll).toMatchObject({ voters: 1, choices: [{ votes: 0 }, { votes: 1 }] })
    expect(await actions.pin('b', poll.id, true)).toBe(false)
    expect(await actions.pin('a', poll.id, true)).toBe(true)
    expect((await crewOf('b', id))!.pins).toEqual([{ id: poll.id, text: 'Poll: Where?' }])
    await actions.star('b', poll.id, true)
    expect(await actions.starred('b', id)).toHaveLength(1)
    expect(await actions.starred('a', id)).toHaveLength(0)
    expect((await actions.search('b', id, 'chang')).map((m) => m.text)).toEqual(['changed'])
    expect(await actions.search('b', id, '%')).toEqual([])
    const changed = (await actions.search('a', id, 'changed'))[0]
    expect(await actions.forward('a', changed.id, ['b', 'nobody'], async () => true)).toBe(1)
    expect((await crewOf('b', 'a'))!.messages.at(-1)).toMatchObject({ text: 'changed', forwarded: true })
  })

  it('respects admin-only sending and the role rules', async () => {
    expect(await crew.updateCrew('b', id, { name: 'Mine' })).toBe(false)
    await crew.updateCrew('a', id, { whoSends: 'admins' })
    expect(await sendMessage('b', id, 'hi', undefined)).toBeNull()
    expect(await crew.setRole('a', id, 'b', 'admin')).toBe(true)
    expect(await sendMessage('b', id, 'hi', undefined)).not.toBeNull()
    expect(await crew.removeMember('b', id, 'a')).toBe(false)
    expect(await crew.setRole('b', id, 'c', 'owner')).toBe(false)
    expect(await crew.removeMember('b', id, 'c')).toBe(true)
    expect(await crewOf('c', id)).toBeUndefined()
  })

  it('joins by invite, hands over ownership and disappears when empty', async () => {
    const code = (await crew.crewInfo('a', id))!.inviteCode!
    expect(await crew.joinByCode('d', 'wrong')).toBeNull()
    expect(await crew.joinByCode('d', code)).toBe(id)
    expect((await crewOf('d', id))!.messages).toHaveLength(1) // nothing from before joining
    await crew.leaveCrew('a', id)
    expect((await crew.crewInfo('b', id))!.role).toBe('owner')
    await crew.leaveCrew('b', id)
    await crew.leaveCrew('d', id)
    expect(await crew.invitePreview('a', code)).toBeNull()
  })

  it('pins, archives and clears a conversation for one person only', async () => {
    await sendMessage('a', 'b', 'keep this', undefined)
    expect(await actions.setChatPref('a', 'b', { pinned: true, muted: true })).toBe(true)
    expect((await getChats('a')).chats.find((c) => c.userId === 'b')).toMatchObject({ pinned: true, muted: true })
    expect((await getChats('b')).chats.find((c) => c.userId === 'a')!.pinned).toBeUndefined()
    await actions.clearChat('a', 'b')
    expect((await getChats('a')).chats.find((c) => c.userId === 'b')).toBeUndefined()
    expect((await getChats('b')).chats.find((c) => c.userId === 'a')!.messages.length).toBeGreaterThan(0)
  })

  it('lets messages disappear', async () => {
    expect(await actions.setTimer('a', 'b', 5)).toBe(false)
    expect(await actions.setTimer('a', 'b', 86400)).toBe(true)
    const m = await sendMessage('a', 'b', 'soon gone', undefined)
    expect(m!.expiresAt).toBeGreaterThan(Date.now())
  })
})
