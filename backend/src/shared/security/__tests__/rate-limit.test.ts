import express from 'express'
import type { AddressInfo } from 'node:net'
import { describe, expect, it } from 'vitest'
import { applyLimits } from '../limits.js'

async function start() {
  const app = express()
  app.use(express.json())
  applyLimits(app)
  app.post('/api/auth/login', (req, res) => { res.status(req.body.password === 'right' ? 200 : 401).json({}) })
  const server = app.listen(0)
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/auth/login`
  const login = (identifier: string, password: string) =>
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier, password }) }).then((r) => r.status)
  return { login, close: () => server.close() }
}

describe('sign-in limit', () => {
  it('blocks after 8 wrong passwords, only for that account, and ignores successful sign-ins', async () => {
    const { login, close } = await start()
    for (let i = 0; i < 12; i++) expect(await login('good@example.com', 'right')).toBe(200)
    for (let i = 0; i < 8; i++) expect(await login('a@example.com', 'wrong')).toBe(401)
    expect(await login('A@example.com ', 'right')).toBe(429)
    expect(await login('b@example.com', 'right')).toBe(200)
    close()
  })
})
