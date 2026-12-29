import { createTransport, type Transporter } from 'nodemailer'

type SendOtpResult = {
  success: boolean
  error?: string
}

const EMAIL_SUBJECT = 'Your HOPOMO verification code'

let transporter: Transporter | null = null

// Some hosts block email ports. There a small Google Apps Script sends the mail instead, over ordinary HTTPS
// (see docs/email-script.gs). Both settings together switch this on.
function readScript(): { url: string; key: string } | null {
  const url = process.env.EMAIL_SCRIPT_URL
  const key = process.env.EMAIL_SCRIPT_KEY
  return url && key ? { url, key } : null
}

async function sendByScript(script: { url: string; key: string }, mail: { to: string; subject: string; html: string; text: string }): Promise<SendOtpResult> {
  try {
    const response = await fetch(script.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: script.key, ...mail }),
      signal: AbortSignal.timeout(15000),
    })
    const reply = (await response.json().catch(() => null)) as { ok?: boolean } | null
    return reply?.ok ? { success: true } : { success: false, error: `Email script did not accept the message (HTTP ${response.status})` }
  } catch (error) {
    return { success: false, error: String((error as Error)?.message ?? 'Email delivery failed') }
  }
}

function readConfig(): { user: string; appPassword: string; from: string } | null {
  const user = process.env.GMAIL_SMTP_USER
  const appPassword = process.env.GMAIL_SMTP_APP_PASSWORD
  const from = process.env.EMAIL_FROM

  if (!user || !appPassword || !from) return null

  return { user, appPassword, from }
}

function getTransporter(): Transporter | null {
  const config = readConfig()
  if (!config) return null

  if (!transporter) {
    transporter = createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      // Keep the connection open, so each code does not wait for a new login.
      pool: true,
      connectionTimeout: 10000,
      socketTimeout: 15000,
      auth: {
        user: config.user,
        pass: config.appPassword,
      },
    })
  }

  return transporter
}

/**
 * Whether email delivery is configured (GMAIL_SMTP_USER, GMAIL_SMTP_APP_PASSWORD and EMAIL_FROM set).
 * When false, OTP creation still works but no email is sent — graceful
 * degradation so registration is never blocked by missing email config.
 */
export function isEmailConfigured(): boolean {
  return Boolean(readScript() ?? readConfig())
}

/**
 * Send a one-time verification code by email.
 *
 * The OTP is placed in the email body only; it is never logged and never
 * returned in an API response. When email is not configured this is a
 * no-op that resolves successfully so callers can proceed without email.
 * When configured but delivery fails, it returns success:false without
 * exposing the OTP or any API secret.
 */
export async function sendOtpEmail(input: {
  to: string
  code: string
  subject?: string
}): Promise<SendOtpResult> {
  const mail = {
    to: input.to,
    subject: input.subject ?? EMAIL_SUBJECT,
    html: `<p>Your HOPOMO verification code is <strong>${input.code}</strong>. It expires in 5 minutes.</p>`,
    text: `Your HOPOMO verification code is ${input.code}. It expires in 5 minutes.`,
  }
  const script = readScript()
  if (script) return sendByScript(script, mail)

  const config = readConfig()
  if (!config) {
    return { success: true }
  }

  const transport = getTransporter()
  if (!transport) {
    return { success: false, error: 'Email transporter unavailable' }
  }

  try {
    const response = await transport.sendMail({
      from: config.from,
      ...mail,
    })

    if (!response.accepted?.length) {
      return {
        success: false,
        error: 'Email delivery failed: no recipients accepted',
      }
    }

    return { success: true }
  } catch (error) {
    return {
      success: false,
      error: String((error as Error)?.message ?? 'Email delivery failed'),
    }
  }
}