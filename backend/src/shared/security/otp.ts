import {
  createHmac,
  randomInt,
  timingSafeEqual,
} from 'node:crypto'

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET

  if (!secret || secret.length < 64) {
    throw new Error('AUTH_SECRET is missing or invalid')
  }

  return secret
}

export function generateOtp(): string {
  return randomInt(100000, 1000000).toString()
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

function createOtpPayload(
  code: string,
  purpose: string,
  userId: string,
  email: string,
): string {
  return JSON.stringify([
    purpose.trim(),
    userId,
    normalizeEmail(email),
    code,
  ])
}

export function hashOtp(
  code: string,
  purpose: string,
  userId: string,
  email: string,
): string {
  if (!/^\d{6}$/.test(code)) {
    throw new Error('OTP must be exactly 6 digits')
  }

  if (!purpose.trim()) {
    throw new Error('OTP purpose is required')
  }

  if (!userId.trim()) {
    throw new Error('User ID is required')
  }

  if (!email.trim()) {
    throw new Error('Email is required')
  }

  const payload = createOtpPayload(
    code,
    purpose,
    userId,
    email,
  )

  return createHmac('sha256', getAuthSecret())
    .update(payload)
    .digest('hex')
}

export function verifyOtp(
  code: string,
  purpose: string,
  userId: string,
  email: string,
  storedHash: string,
): boolean {
  if (!/^\d{6}$/.test(code)) {
    return false
  }

  if (
    !purpose.trim() ||
    !userId.trim() ||
    !email.trim()
  ) {
    return false
  }

  if (!/^[a-f0-9]{64}$/i.test(storedHash)) {
    return false
  }

  const calculatedHash = hashOtp(
    code,
    purpose,
    userId,
    email,
  )

  const calculatedBuffer = Buffer.from(
    calculatedHash,
    'hex',
  )

  const storedBuffer = Buffer.from(
    storedHash,
    'hex',
  )

  return timingSafeEqual(
    calculatedBuffer,
    storedBuffer,
  )
}