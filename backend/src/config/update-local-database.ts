// Brings the database on this computer up to date when the server starts, so pulling new code is enough.
// It only ever adds tables, columns and indexes: nothing is removed or rewritten.
// The online database is touched only when AUTO_UPDATE_DATABASE=1 (set on the live server).
import { readdirSync, readFileSync } from 'node:fs'
import { client } from './database.js'

const folder = new URL('../../drizzle/', import.meta.url)
const ADDS = /^(CREATE TABLE|CREATE UNIQUE INDEX|CREATE INDEX|ALTER TABLE `\w+` ADD )/

export function addingStatements(sql: string): string[] {
  return sql.split(/--> statement-breakpoint|;\s*(?=\n|$)/)
    .map((part) => part.replace(/^\s*--.*$/gm, '').replace('IF NOT EXISTS ', '').trim().replace(/;$/, '')) // without it, "already there" is reported and not counted
    .filter((part) => ADDS.test(part))
}

export async function updateLocalDatabase(url = process.env.TURSO_DATABASE_URL ?? ''): Promise<number> {
  if (!url.startsWith('file:') && process.env.AUTO_UPDATE_DATABASE !== '1') return 0
  let added = 0
  for (const file of readdirSync(folder).filter((name) => name.endsWith('.sql')).sort()) {
    for (const statement of addingStatements(readFileSync(new URL(file, folder), 'utf8'))) {
      try {
        await client.execute(statement)
        added += 1
      } catch (error) {
        if (!/already exists|duplicate column/i.test(String(error))) console.error(`Database update failed (${file}):`, error)
      }
    }
  }
  if (added) console.log(`Database updated (${added} changes).`)
  return added
}
