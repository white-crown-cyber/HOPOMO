// Who has a story right now, and which one is open. Every picture in the app reads this.
import { create } from 'zustand'
import { fetchStories, type StoryGroup } from '../services/storiesApi'

interface State {
  groups: StoryGroup[]
  viewing?: { groups: StoryGroup[]; start: number }
  refresh: () => Promise<void>
  open: (userId: string) => void
  close: () => void
  clear: () => void
}

let session = 0 // answers that arrive after sign-out are thrown away

export const useStories = create<State>((set, get) => ({
  groups: [],
  refresh: async () => {
    const mine = session
    const groups = await fetchStories().catch(() => null) // keep what is shown; the next check tries again
    if (groups && mine === session) set({ groups })
  },
  open: (userId) => {
    const { groups } = get()
    const start = groups.findIndex((g) => g.person.id === userId)
    if (start >= 0) set({ viewing: { groups, start } })
  },
  close: () => {
    set({ viewing: undefined })
    void get().refresh()
  },
  clear: () => { session += 1; set({ groups: [], viewing: undefined }) },
}))
