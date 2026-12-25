// One-command health report for sign-in problems. Read-only, and prints no passwords or keys.
// Usage (in backend/): npm run diagnose -- someone@example.com
import 'dotenv/config'
import { createClient } from '@libsql/client'
import { createTransport } from 'nodemailer'

const LIMIT_MS = 20000

async function check(label: string, run: () => Promise<string>): Promise<void> {
  const start = Date.now()
  let timer: NodeJS.Timeout | undefined
  const seconds = () => `${((Date.now() - start) / 1000).toFixed(1)}s`
  try {
    const slow = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('TIMEOUT')), LIMIT_MS)
    })
    const result = await Promise.race([run(), slow])
    console.log(`OK    ${label} (${seconds()}) ${result}`)
  } catch (error) {
    // Only the error code or name: full messages can contain addresses or keys.
    const e = error as { code?: string; message?: string; cause?: { code?: string } }
    const reason = e.message === 'TIMEOUT' ? 'TIMEOUT' : (e.cause?.code ?? e.code ?? 'ERROR')
    console.log(`FAIL  ${label} (${seconds()}) ${reason}`)
  } finally {
    clearTimeout(timer)
  }
}

async function main(): Promise<void> {
  const email = process.argv[2]?.trim().toLowerCase()

  console.log('--- Settings (.env) ---')
  for (const name of [
    'TURSO_DATABASE_URL', 'TURSO_AUTH_TOKEN', 'AUTH_SECRET',
    'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_CALLBACK_URL',
    'GMAIL_SMTP_USER', 'GMAIL_SMTP_APP_PASSWORD', 'EMAIL_FROM',
  ]) {
    console.log(`${process.env[name] ? 'OK   ' : 'FAIL '} ${name} ${process.env[name] ? 'set' : 'MISSING'}`)
  }

  console.log('--- Database ---')
  const url = process.env.TURSO_DATABASE_URL
  if (url) {
    const db = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN })
    for (let i = 1; i <= 5; i++) {
      await check(`database try ${i}`, async () => {
        await db.execute('SELECT 1')
        return ''
      })
    }

    if (email) {
      await check('account lookup', async () => {
        const user = await db.execute({
          sql: 'SELECT id, email_verified_at FROM users WHERE email = ?',
          args: [email],
        })
        if (!user.rows.length) return '-> no account with this email'
        const methods = await db.execute({
          sql: 'SELECT provider FROM auth_accounts WHERE user_id = ?',
          args: [user.rows[0].id as string],
        })
        const list = methods.rows.map((row) => row.provider).join(', ') || 'none'
        const verified = user.rows[0].email_verified_at ? 'yes' : 'no'
        return `-> account found, sign-in method: ${list}, email verified: ${verified}`
      })
    } else {
      console.log('(add an email after the command to see how that account signs in)')
    }
    db.close()
  }

  console.log('--- Google ---')
  await check('reach Google', async () => {
    const reply = await fetch('https://www.googleapis.com/oauth2/v3/certs')
    return `-> HTTP ${reply.status}`
  })

  console.log('--- Email ---')
  const user = process.env.GMAIL_SMTP_USER
  const pass = process.env.GMAIL_SMTP_APP_PASSWORD
  if (user && pass) {
    await check('Gmail login (no email is sent)', async () => {
      const mail = createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass } })
      try {
        await mail.verify()
      } finally {
        mail.close()
      }
      return ''
    })
  }
}

void main().then(() => process.exit(0))
