
import bcrypt from 'bcryptjs'

const SALT_ROUNDS = 12

export async function hashPassword(password: string): Promise<string> {
  if (!password) {
    throw new Error('Password is required')
  }

  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('Password cannot exceed 72 bytes')
  }

  return bcrypt.hash(password, SALT_ROUNDS)
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  if (!password || !passwordHash) {
    return false
  }

  return bcrypt.compare(password, passwordHash)
}
