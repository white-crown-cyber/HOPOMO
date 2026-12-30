// Deletes EVERY account and everything that belongs to it. This cannot be undone.
// Usage (in backend/):
//   npm run reset-accounts -- --yes           the database in .env
//   npm run reset-accounts -- --yes --turso   the Turso database saved in .env.turso.backup
import { config } from 'dotenv'
import { createClient } from '@libsql/client'

const turso = process.argv.includes('--turso')
config({ path: turso ? '.env.turso.backup' : '.env' })

async function main(): Promise<void> {
  const url = process.env.TURSO_DATABASE_URL
  if (!url) throw new Error('TURSO_DATABASE_URL is missing')
  const where = url.startsWith('file:') ? 'the LOCAL database' : 'the ONLINE Turso database'

  if (!process.argv.includes('--yes')) {
    console.log(`This would delete every account in ${where}. Add --yes to really do it.`)
    return
  }

  const db = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN })
  const existing = await db.execute("SELECT name FROM sqlite_master WHERE type = 'table'")
  const tables = new Set(existing.rows.map((row) => String(row.name)))
  // Children first, then users.
  const order = ['hidden_posts', 'read_notes', 'story_views', 'stories', 'comment_likes', 'reports', 'moderation_log', 'blocks', 'posts', 'verification_codes', 'post_views', 'push_subscriptions', 'call_permissions', 'sessions', 'auth_accounts', 'users']
  await db.batch(order.filter((t) => tables.has(t)).map((t) => `DELETE FROM ${t}`), 'write')
  db.close()
  console.log(`Done: all accounts deleted from ${where}.`)
}

void main()
