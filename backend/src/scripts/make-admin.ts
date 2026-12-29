// Gives (or takes away) the admin role. There is no way to do this from the app.
// Usage (in backend/): npm run make-admin -- you@example.com        (add --remove to take it away)
import 'dotenv/config'
import { createClient } from '@libsql/client'

async function main(): Promise<void> {
  const url = process.env.TURSO_DATABASE_URL
  if (!url) throw new Error('TURSO_DATABASE_URL is missing')
  const email = process.argv[2]?.trim().toLowerCase()
  const remove = process.argv.includes('--remove')
  if (!email?.includes('@')) return console.log('Usage: npm run make-admin -- you@example.com')

  const db = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN })
  const result = await db.execute({
    sql: `update users set role = ? where lower(email) = ? and email_verified_at is not null`,
    args: [remove ? null : 'admin', email],
  })
  db.close()
  console.log(result.rowsAffected
    ? `${email} is ${remove ? 'no longer an admin' : 'now an admin. Open Settings in the app.'}`
    : 'No verified account has that email.')
}

void main()
