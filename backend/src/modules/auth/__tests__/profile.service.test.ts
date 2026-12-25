import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ limit: vi.fn(), set: vi.fn() }))

vi.mock('../../../config/database.js', () => ({
  db: {
    select: () => ({ from: () => ({ where: () => ({ limit: mocks.limit }) }) }),
    update: () => ({ set: mocks.set }),
  },
}))

import { updateProfile } from '../services/profile.service.js'

const input = { username: 'New_Name', displayName: 'New Name', bio: 'Hi' }

describe('Profile Service', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.limit.mockResolvedValue([])
    mocks.set.mockReturnValue({ where: async () => undefined })
  })

  it('saves a valid profile', async () => {
    expect(await updateProfile('me', input)).toEqual({ success: true })
    expect(mocks.set).toHaveBeenCalledWith(expect.objectContaining({ username: 'new_name', bio: 'Hi' }))
  })

  it('rejects a taken Signature ID', async () => {
    mocks.limit.mockResolvedValue([{ id: 'other' }])
    expect(await updateProfile('me', input)).toMatchObject({ success: false, status: 409 })
    expect(mocks.set).not.toHaveBeenCalled()
  })

  it('rejects an invalid Signature ID', async () => {
    expect(await updateProfile('me', { ...input, username: 'a b' })).toMatchObject({ status: 400 })
  })
})
