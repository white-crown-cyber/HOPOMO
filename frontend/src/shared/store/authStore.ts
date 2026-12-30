import { turnOffPush } from '../services/push'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useApp } from './appStore'

import {
  fetchMe,
  login,
  logout,
  register,
  verifyEmailCode,
  resendVerification,
  updateProfile,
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

  verifyEmail: (code: string) => Promise<string | null>

  resendVerification: () => Promise<string | null>

  saveProfile: (input: Parameters<typeof updateProfile>[0]) => Promise<string | null>

  setNotice: (notice: string) => void
}

export const useAuth = create<AuthState>()(
  persist(
    (set, get) => {
      // Refresh account session from backend.
      // `null` means the server confirmed the session is invalid/expired, so the
      // user is genuinely signed out. `undefined` means the request failed for a
      // transient reason (network blip, timeout, 5xx) and the auth state is
      // unknown: never downgrade a signed-in user to signedOut in that case.
      const refresh = async (): Promise<AccountUser | null | undefined> => {
        const user = await fetchMe()

        if (user === undefined) {
          // Unknown auth state. If we already know we are signed in, keep the
          // current session untouched. If we were unsigned (or never verified),
          // a retry on the next boot will resolve it.
          if (get().status === 'signedIn') return undefined
          return null
        }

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
          const previous = useApp.getState().lastUserId
          const user = await refresh()
          if (user && previous && previous !== user.id) {
            useApp.getState().resetUserState()
          }
          if (user) {
            useApp.setState({ lastUserId: user.id })
          }
        },

        // Sign in with email/username and password
        signIn: async (identifier, password) => {
          const error = await login(identifier, password)

          if (error) {
            return error
          }

          const previous = useApp.getState().lastUserId
          const user = await refresh()

          if (!user) {
            return 'Signed in, but the session could not be started. Please try again.'
          }

          if (previous && previous !== user.id) {
            useApp.getState().resetUserState()
          }
          useApp.setState({ lastUserId: user.id })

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
          await turnOffPush().catch(() => {}) // this device stops getting notifications
          const error = await logout()

          if (error) {
            return error
          }

          useApp.getState().resetUserState()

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

        // Verify email with OTP code
        verifyEmail: async (code) => {
          const error = await verifyEmailCode(code)

          if (error) {
            return error
          }

          // Refresh user to get updated emailVerifiedAt
          await refresh()

          return null
        },

        // Resend verification email
        resendVerification: async () => {
          const error = await resendVerification()

          return error
        },

        // Save profile on the server, then reload the account
        saveProfile: async (input) => {
          const error = await updateProfile(input)

          if (error) {
            return error
          }

          await refresh()

          return null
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