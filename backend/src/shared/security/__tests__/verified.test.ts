import { describe, expect, it } from 'vitest'
import { isVerifiedAccount } from '../verified.js'

describe('isVerifiedAccount', () => {
  it('verifies the official account once its email is proven', () => {
    expect(isVerifiedAccount('hopomo.official@gmail.com', new Date())).toBe(true)
  })

  it('refuses an unproven email', () => {
    expect(isVerifiedAccount('hopomo.official@gmail.com', null)).toBe(false)
  })

  it('refuses every other account', () => {
    expect(isVerifiedAccount('someone@gmail.com', new Date())).toBe(false)
    expect(isVerifiedAccount(null, new Date())).toBe(false)
  })
})
