import 'dotenv/config'
import { describe, it, expect } from 'vitest'

import {
  hashPassword,
  verifyPassword,
} from '../password.js'

import {
  generateOtp,
  hashOtp,
  verifyOtp,
} from '../otp.js'

const TEST_USER_ID = 'test-user-123'
const TEST_EMAIL = 'test@hopomo.com'
const PURPOSE = 'email_verification'

describe('Password Security', () => {
  it('should hash a password', async () => {
    const password = 'HopomoTest@123'
    const hashed = await hashPassword(password)

    expect(hashed).not.toBe(password)
    expect(hashed).toBeTruthy()
  })

  it('should verify the correct password', async () => {
    const password = 'HopomoTest@123'
    const hashed = await hashPassword(password)

    expect(
      await verifyPassword(password, hashed),
    ).toBe(true)
  })

  it('should reject an incorrect password', async () => {
    const hashed = await hashPassword(
      'HopomoTest@123',
    )

    expect(
      await verifyPassword('WrongPassword', hashed),
    ).toBe(false)
  })
})

describe('OTP Security', () => {
  it('should generate a 6-digit OTP', () => {
    const otp = generateOtp()

    expect(otp).toMatch(/^\d{6}$/)
  })

  it('should generate different OTPs', () => {
    const generated = new Set(
      Array.from({ length: 20 }, () => generateOtp()),
    )

    expect(generated.size).toBeGreaterThan(1)
  })

  it('should hash an OTP', () => {
    const otp = '123456'

    const hashed = hashOtp(
      otp,
      PURPOSE,
      TEST_USER_ID,
      TEST_EMAIL,
    )

    expect(hashed).not.toBe(otp)
    expect(hashed).toMatch(/^[a-f0-9]{64}$/)
  })

  it('should verify the correct OTP', () => {
    const otp = '123456'

    const hashed = hashOtp(
      otp,
      PURPOSE,
      TEST_USER_ID,
      TEST_EMAIL,
    )

    expect(
      verifyOtp(
        otp,
        PURPOSE,
        TEST_USER_ID,
        TEST_EMAIL,
        hashed,
      ),
    ).toBe(true)
  })

  it('should reject an incorrect OTP', () => {
    const hashed = hashOtp(
      '123456',
      PURPOSE,
      TEST_USER_ID,
      TEST_EMAIL,
    )

    expect(
      verifyOtp(
        '654321',
        PURPOSE,
        TEST_USER_ID,
        TEST_EMAIL,
        hashed,
      ),
    ).toBe(false)
  })

  it('should reject an OTP with a different purpose', () => {
    const hashed = hashOtp(
      '123456',
      PURPOSE,
      TEST_USER_ID,
      TEST_EMAIL,
    )

    expect(
      verifyOtp(
        '123456',
        'phone_verification',
        TEST_USER_ID,
        TEST_EMAIL,
        hashed,
      ),
    ).toBe(false)
  })

  it('should reject an OTP for a different user', () => {
    const hashed = hashOtp(
      '123456',
      PURPOSE,
      TEST_USER_ID,
      TEST_EMAIL,
    )

    expect(
      verifyOtp(
        '123456',
        PURPOSE,
        'different-user',
        TEST_EMAIL,
        hashed,
      ),
    ).toBe(false)
  })

  it('should reject an OTP for a different email', () => {
    const hashed = hashOtp(
      '123456',
      PURPOSE,
      TEST_USER_ID,
      TEST_EMAIL,
    )

    expect(
      verifyOtp(
        '123456',
        PURPOSE,
        TEST_USER_ID,
        'other@hopomo.com',
        hashed,
      ),
    ).toBe(false)
  })

  it('should normalize email addresses', () => {
    const hashed = hashOtp(
      '123456',
      PURPOSE,
      TEST_USER_ID,
      'TEST@HOPOMO.COM',
    )

    expect(
      verifyOtp(
        '123456',
        PURPOSE,
        TEST_USER_ID,
        'test@hopomo.com',
        hashed,
      ),
    ).toBe(true)
  })

  it('should reject an invalid OTP format', () => {
    const hashed = hashOtp(
      '123456',
      PURPOSE,
      TEST_USER_ID,
      TEST_EMAIL,
    )

    expect(
      verifyOtp(
        '12345',
        PURPOSE,
        TEST_USER_ID,
        TEST_EMAIL,
        hashed,
      ),
    ).toBe(false)
  })

  it('should reject an invalid stored hash', () => {
    expect(
      verifyOtp(
        '123456',
        PURPOSE,
        TEST_USER_ID,
        TEST_EMAIL,
        'invalid-hash',
      ),
    ).toBe(false)
  })
})