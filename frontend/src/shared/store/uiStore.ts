// Preferences kept on this device: theme, desktop sidebar width and Snips playback.
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export const SIDEBAR = { min: 76, max: 300, default: 224 }

interface UiState {
  sidebarWidth: number
  autoplay: boolean // Snips start playing when they are on screen
  sound: boolean // Snips play with sound
  theme: 'system' | 'light' | 'dark'
  setSidebarWidth: (width: number) => void
  setPref: (key: 'autoplay' | 'sound', value: boolean) => void
  setTheme: (theme: 'system' | 'light' | 'dark') => void
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      sidebarWidth: SIDEBAR.default,
      autoplay: true,
      sound: false,
      theme: 'system',
      setSidebarWidth: (width) => set({ sidebarWidth: Math.min(SIDEBAR.max, Math.max(SIDEBAR.min, width)) }),
      setPref: (key, value) => set({ [key]: value }),
      setTheme: (theme) => set({ theme }),
    }),
    {
      name: 'hopomo-ui',
      version: 3,
      migrate: (old) => ({ sidebarWidth: SIDEBAR.default, autoplay: true, sound: false, theme: 'system', ...(old as object) }),
      partialize: (s) => ({ sidebarWidth: s.sidebarWidth, autoplay: s.autoplay, sound: s.sound, theme: s.theme }),
    },
  ),
)
