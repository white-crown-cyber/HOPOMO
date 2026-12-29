// Tells an open app that something in its Relay changed, so it looks at once instead of waiting.
// Only the word "changed" is sent, never any content. Kept in memory: one server.
import type { Response } from 'express'

const MAX_PER_PERSON = 5
const open = new Map<string, Set<Response>>()

export function listen(userId: string, response: Response) {
  const mine = open.get(userId) ?? new Set<Response>()
  open.set(userId, mine)
  if (mine.size >= MAX_PER_PERSON) {
    const oldest = mine.values().next().value!
    mine.delete(oldest)
    oldest.end()
  }
  mine.add(response)
  response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
  response.write('retry: 5000\n\n')
  // A quiet line now and then, so nothing in between closes the connection.
  const beat = setInterval(() => response.write(': \n\n'), 25_000)
  response.on('close', () => {
    clearInterval(beat)
    mine.delete(response)
    if (!mine.size && open.get(userId) === mine) open.delete(userId)
  })
}

export function changed(userId: string) {
  for (const response of open.get(userId) ?? []) response.write('data: changed\n\n')
}
