// Stops someone from trying again and again. Counts are kept in memory, which is enough for one server;
// with several servers this needs a shared store.
import type { Request, RequestHandler } from 'express'

interface Options {
  max: number
  windowMs: number
  key: (request: Request) => string
  onlyFailures?: boolean // successful requests are not counted (sign-in)
}

export function rateLimit({ max, windowMs, key, onlyFailures }: Options): RequestHandler {
  const hits = new Map<string, { count: number; until: number }>()

  return (request, response, next) => {
    const now = Date.now()
    if (hits.size > 5000) for (const [k, v] of hits) if (v.until <= now) hits.delete(k)

    const id = key(request)
    let entry = hits.get(id)
    if (!entry || entry.until <= now) {
      entry = { count: 0, until: now + windowMs }
      hits.set(id, entry)
    }

    if (entry.count >= max) {
      const minutes = Math.ceil((entry.until - now) / 60_000)
      response.setHeader('Retry-After', Math.ceil((entry.until - now) / 1000))
      response.status(429).json({ success: false, message: `Too many tries. Please wait ${minutes} minute${minutes === 1 ? '' : 's'} and try again.` })
      return
    }

    // Counted before the work starts, so many requests at once cannot slip through.
    entry.count += 1
    if (onlyFailures) {
      const counted = entry
      response.on('finish', () => { if (response.statusCode < 400) counted.count -= 1 })
    }
    next()
  }
}
