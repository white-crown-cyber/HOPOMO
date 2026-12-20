export function timeAgo(time: number) {
  const minutes = Math.floor((Date.now() - time) / 60000)
  if (minutes < 1) return 'now'
  if (minutes < 60) return `${minutes}m`
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h`
  return `${Math.floor(minutes / 1440)}d`
}

export const timeAgoLong = (time: number) => (timeAgo(time) === 'now' ? 'just now' : `${timeAgo(time)} ago`)

// Short counts used everywhere: 999 -> 999, 1,200 -> 1.2K, 15,000 -> 15K, 1,200,000 -> 1.2M, 1,000,000,000 -> 1B.
// Rounds down so a number never looks bigger than it is (999,999 -> 999.9K, not 1000K).
const UNITS = [{ size: 1e12, unit: 'T' }, { size: 1e9, unit: 'B' }, { size: 1e6, unit: 'M' }, { size: 1e3, unit: 'K' }]

export function formatCount(value: number): string {
  const n = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0))
  for (const { size, unit } of UNITS) {
    if (n >= size) return `${(Math.floor((n / size) * 10) / 10).toString()}${unit}`
  }
  return String(n)
}

export const monthYear = (time: number) => new Date(time).toLocaleDateString('en', { month: 'short', year: 'numeric' })
