// Who is using the app: a signed-in account, or a guest. Only the guest choice is remembered on this device;
// the account itself always comes from the server session cookie.
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { fetchMe, login, logout, register, type AccountUser } from '../services/authApi'

interface AuthState {
  status: 'checking' | 'signedIn' | 'signedOut'
  user: AccountUser | null
  guest: boolean
  notice: string // a message for the Welcome screen, such as why Google sign-in failed
  init: () => Promise<void>
  signIn: (identifier: string, password: string) => Promise<string | null>
  signUp: (input: { username: string; displayName: string; email: string; password: string }) => Promise<string | null>
  signOut: () => Promise<string | null>
  continueAsGuest: () => void
  setNotice: (notice: string) => void
}

export const useAuth = create<AuthState>()(
  persist(
    (set, get) => {
      // Ask the server who is signed in and update the state.
      const refresh = async () => {
        const user = await fetchMe()
        set(user ? { status: 'signedIn', user, guest: false, notice: '' } : { status: 'signedOut', user: null })
        return user
      }

      return {
        status: 'checking',
        user: null,
        guest: false,
        notice: '',
        init: async () => { await refresh() },
        signIn: async (identifier, password) => {
          const error = await login(identifier, password)
          if (error) return error
          return (await refresh()) ? null : 'Signed in, but the session could not be started. Please try again.'
        },
        signUp: async (input) => {
          const error = await register(input)
          if (error) return error
          return get().signIn(input.username, input.password)
        },
        signOut: async () => {
          const error = await logout()
          if (error) return error
          set({ status: 'signedOut', user: null, guest: false, notice: '' })
          return null
        },
        continueAsGuest: () => set({ guest: true, notice: '' }),
        setNotice: (notice) => set({ notice }),
      }
    },
    {
      name: 'hopomo-auth',
      version: 1,
      partialize: (s) => ({ guest: s.guest }),
    },
  ),
)
