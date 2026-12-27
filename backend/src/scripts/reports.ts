// Lists what people reported, newest first. Usage (in backend/): npm run reports
import 'dotenv/config'
import { createClient } from '@libsql/client'

async function main(): Promise<void> {
  const url = process.env.TURSO_DATABASE_URL
  if (!url) throw new Error('TURSO_DATABASE_URL is missing')
  const db = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN })
  const { rows } = await db.execute(`
    select r.created_at as at, r.target_type as type, r.reason, me.username as reporter,
      coalesce(u.username, author.username) as about, p.id as post
    from reports r
    join users me on me.id = r.reporter_id
    left join users u on r.target_type = 'user' and u.id = r.target_id
    left join posts p on r.target_type = 'post' and p.id = r.target_id
    left join users author on author.id = p.author_id
    order by r.created_at desc limit 200`)
  db.close()
  if (!rows.length) console.log('No reports.')
  for (const row of rows) {
    const about = row.about ? `@${String(row.about)}` : 'something already deleted'
    console.log(`${new Date(Number(row.at)).toLocaleString()}  @${String(row.reporter)} reported ${String(row.type)} by ${about}${row.post ? ` (/post/${String(row.post)})` : ''}: ${String(row.reason)}`)
  }
}

void main()
