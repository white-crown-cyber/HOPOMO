// Saves the whole database to one file in backend/backups/, or puts such a file into an empty database.
// The file holds emails and password hashes: keep it private.
// Usage (in backend/): npm run backup          npm run restore -- backups/<file>.sql
import 'dotenv/config'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createClient, type Client } from '@libsql/client'

const literal = (value: unknown) =>
  value === null ? 'NULL'
    : typeof value === 'number' || typeof value === 'bigint' ? String(value)
      : value instanceof ArrayBuffer ? `X'${Buffer.from(value).toString('hex')}'`
        : `'${String(value).replace(/'/g, "''")}'`

export async function dump(db: Client): Promise<string> {
  const schema = await db.execute(`select type, name, sql from sqlite_master where sql is not null and name not like 'sqlite_%' and name not like '\\_%' escape '\\' order by type desc`)
  const out = ['PRAGMA foreign_keys=OFF;']
  for (const row of schema.rows) out.push(`${String(row.sql).replace(/^CREATE (TABLE|UNIQUE INDEX|INDEX) /, 'CREATE $1 IF NOT EXISTS ')};`)
  for (const table of schema.rows.filter((r) => r.type === 'table')) {
    const rows = await db.execute(`select * from "${String(table.name)}"`)
    const columns = rows.columns.map((c) => `"${c}"`).join(',')
    for (const row of rows.rows) out.push(`INSERT INTO "${String(table.name)}" (${columns}) VALUES (${rows.columns.map((_, i) => literal(row[i])).join(',')});`)
  }
  out.push('PRAGMA foreign_keys=ON;')
  return out.join('\n') + '\n'
}

// Only into a database with no accounts, so nothing can be written over.
export async function restore(db: Client, sql: string): Promise<boolean> {
  const has = await db.execute(`select 1 from sqlite_master where type = 'table' and name = 'users'`)
  if (has.rows.length && (await db.execute('select 1 from users limit 1')).rows.length) return false
  await db.executeMultiple(sql)
  return true
}

async function main(): Promise<void> {
  const url = process.env.TURSO_DATABASE_URL
  if (!url) throw new Error('TURSO_DATABASE_URL is missing')
  const db = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN })
  if (process.argv[2] === 'restore') {
    const file = process.argv[3]
    if (!file) console.log('Usage: npm run restore -- backups/<file>.sql')
    else console.log((await restore(db, readFileSync(file, 'utf8'))) ? 'Restored.' : 'This database already has accounts. Nothing was changed.')
  } else {
    mkdirSync('backups', { recursive: true })
    const file = `backups/hopomo-${new Date().toISOString().replace(/[:.]/g, '-')}.sql`
    writeFileSync(file, await dump(db))
    console.log(`Saved ${file}`)
  }
  db.close()
}

if (process.argv[1]?.includes('backup')) void main()
