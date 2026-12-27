// The order of For You. Simple on purpose: newer is better, people close to you count for more,
// and posts that others liked, commented on or reposted move up.
export interface Signals {
  createdAt: number
  likes: number
  comments: number
  reposts: number
  closeness: 'bonded' | 'following' | 'own' | 'other'
}

const weight = { bonded: 3, following: 2, own: 1.5, other: 1 }

export function score(s: Signals, now: number): number {
  const ageHours = Math.max(0, now - s.createdAt) / 3_600_000
  // Logarithm, so a very popular post cannot stay on top forever.
  const reaction = 1 + Math.log2(1 + s.likes + 2 * s.comments + 2 * s.reposts)
  return (weight[s.closeness] * reaction) / Math.pow(ageHours + 2, 0.8)
}
