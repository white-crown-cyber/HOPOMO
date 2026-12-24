
import { createClient } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql'

const url = process.env.TURSO_DATABASE_URL
const authToken = process.env.TURSO_AUTH_TOKEN

if (!url || !authToken) {
  throw new Error('Turso database environment variables are missing')
}

export const client = createClient({
  url,
  authToken,
})

export const db = drizzle(client)
