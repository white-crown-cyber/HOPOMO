import { describe, expect, it } from 'vitest'
import { score, type Signals } from '../services/ranking.js'

const now = 1_800_000_000_000
const post = (patch: Partial<Signals> = {}): Signals => ({ createdAt: now - 3_600_000, likes: 0, comments: 0, reposts: 0, closeness: 'other', ...patch })

describe('For You order', () => {
  it('prefers newer, closer and more reacted posts', () => {
    expect(score(post(), now)).toBeGreaterThan(score(post({ createdAt: now - 86_400_000 }), now))
    expect(score(post({ closeness: 'bonded' }), now)).toBeGreaterThan(score(post({ closeness: 'following' }), now))
    expect(score(post({ closeness: 'following' }), now)).toBeGreaterThan(score(post(), now))
    expect(score(post({ likes: 5 }), now)).toBeGreaterThan(score(post(), now))
  })

  it('does not keep an old popular post above a fresh one forever', () => {
    const old = post({ createdAt: now - 30 * 86_400_000, likes: 1000, comments: 200 })
    expect(score(post(), now)).toBeGreaterThan(score(old, now))
  })
})
