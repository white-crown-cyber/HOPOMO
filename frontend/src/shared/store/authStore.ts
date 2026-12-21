import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import {
  fetchMe,
  login,
  logout,
  register,
  type AccountUser,
} from '../services/authApi'

type AuthStatus = 'checking' | 'signedIn' | 'signedOut'

interface RegisterInput {
  username: string
  displayName: string
  email: string
  password: string
}

interface AuthState {
  status: AuthStatus
  user: AccountUser | null
  guest: boolean
  notice: string

  init: () => Promise<void>

  signIn: (
    identifier: string,
    password: string
  ) => Promise<string | null>

  signUp: (
    input: RegisterInput
  ) => Promise<string | null>

  signOut: () => Promise<string | null>

  continueAsGuest: () => void

  setNotice: (notice: string) => void
}

export const useAuth = create<AuthState>()(
  persist(
    (set, get) => {
      // Refresh account session from backend
      const refresh = async (): Promise<AccountUser | null> => {
        const user = await fetchMe()

        if (user) {
          set({
            status: 'signedIn',
            user,
            guest: false,
            notice: '',
          })
        } else {
          set({
            status: 'signedOut',
            user: null,
          })
        }

        return user
      }

      return {
        status: 'checking',

        user: null,

        guest: false,

        notice: '',

        // Initialize authentication
        init: async () => {
          await refresh()
        },

        // Sign in with email/username and password
        signIn: async (identifier, password) => {
          const error = await login(identifier, password)

          if (error) {
            return error
          }

          const user = await refresh()

          if (!user) {
            return 'Signed in, but the session could not be started. Please try again.'
          }

          return null
        },

        // Create new account
        signUp: async (input) => {
          const error = await register(input)

          if (error) {
            return error
          }

          return get().signIn(
            input.username,
            input.password
          )
        },

        // Sign out
        signOut: async () => {
          const error = await logout()

          if (error) {
            return error
          }

          set({
            status: 'signedOut',
            user: null,
            guest: false,
            notice: '',
          })

          return null
        },

        // Continue without signing in
        continueAsGuest: () => {
          set({
            guest: true,
            notice: '',
          })
        },

        // Display authentication notices
        setNotice: (notice) => {
          set({ notice })
        },
      }
    },
    {
      name: 'hopomo-auth',

      version: 1,

      // Only guest preference is saved locally.
      // User sessions are verified by backend.
      partialize: (state) => ({
        guest: state.guest,
      }),
    }
  )
)