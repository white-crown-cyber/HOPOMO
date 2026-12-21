import { Resend } from 'resend'

type SendOtpResult = {
  success: boolean
  error?: string
}

const EMAIL_SUBJECT = 'Your HOPOMO verification code'

let client: Resend | null = null

function readConfig(): { apiKey: string; from: string } | null {
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.EMAIL_FROM

  if (!apiKey || !from) return null

  return { apiKey, from }
}

function getClient(): Resend | null {
  const config = readConfig()
  if (!config) return null

  if (!client) {
    client = new Resend(config.apiKey)
  }

  return client
}

/**
 * Whether email delivery is configured (RESEND_API_KEY and EMAIL_FROM set).
 * When false, OTP creation still works but no email is sent — graceful
 * degradation so registration is never blocked by missing email config.
 */
export function isEmailConfigured(): boolean {
  return Boolean(readConfig())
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
}): Promise<SendOtpResult> {
  const config = readConfig()
  if (!config) {
    return { success: true }
  }

  const resend = getClient()
  if (!resend) {
    return { success: false, error: 'Email client unavailable' }
  }

  try {
    const response = await resend.emails.send({
      from: config.from,
      to: input.to,
      subject: EMAIL_SUBJECT,
      html: `<p>Your HOPOMO verification code is <strong>${input.code}</strong>. It expires in 5 minutes.</p>`,
      text: `Your HOPOMO verification code is ${input.code}. It expires in 5 minutes.`,
    })

    if ('error' in response && response.error) {
      return {
        success: false,
        error: String(response.error.message ?? 'Email delivery failed'),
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
