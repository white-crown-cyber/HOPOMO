// The only file that knows where data comes from.
// BACKEND: replace mockRepository with an implementation that calls the API.
import { saveVisit } from './socialApi'
import { snapshot } from '../data/mock'
import type { Snapshot } from '../types/models'

export interface Repository {
  load(): Promise<Snapshot>
  // BACKEND: tell the server that I opened someone's profile, so they can see it in their Profile Visits.
  recordVisit(userId: string): Promise<void>
}

export const mockRepository: Repository = {
  async load() {
    await new Promise((resolve) => setTimeout(resolve, 250)) // lets the loading state be seen
    if (!navigator.onLine) throw new Error('offline')
    return structuredClone(snapshot)
  },
  async recordVisit(userId) {
    await saveVisit(userId).catch(() => {}) // a missed visit is not worth an error message
  },
}

export const repository: Repository = mockRepository
