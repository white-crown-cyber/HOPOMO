import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

import { toast } from '../components/toast'
import { useAuth } from '../store/authStore'

// Google authentication error messages
const messages: Record<string, string> = {
  invalid_state:
    'Sign-in could not be verified. Please try again.',

  google_cancelled:
    'Google sign-in was cancelled.',

  google_unavailable:
    'Google sign-in is not available right now.',

  email_exists:
    'An account with this email already exists. Sign in with that account instead.',

  suspended:
    'This account is suspended. Write to hopomo.official@gmail.com if you think this is a mistake.',

  google_login_failed:
    'Google sign-in did not work. Please try again.',
}

const NO_SESSION =
  'Google accepted your sign-in, but this browser did not keep the session. Open the app at the same address the backend expects (localhost) and try again.'

export function useAuthBoot(): void {
  const navigate = useNavigate()

  useEffect(() => {
    let active = true

    const params = new URLSearchParams(
      window.location.search
    )

    const success = params.get('auth') === 'success'
    const error = params.get('auth_error')

    // Remove authentication parameters from URL
    if (success || error) {
      params.delete('auth')
      params.delete('auth_error')

      const query = params.toString()

      const cleanUrl =
        window.location.pathname +
        (query ? `?${query}` : '') +
        window.location.hash

      window.history.replaceState(
        window.history.state,
        '',
        cleanUrl
      )
    }

    // Handle Google authentication errors
    if (error) {
      useAuth.getState().setNotice(
        messages[error] ?? messages.google_login_failed
      )

      navigate('/welcome', {
        replace: true,
      })
    }

    // Initialize authentication session
    const initialize = async () => {
      await useAuth.getState().init()

      if (!active) return

      const { status } = useAuth.getState()

      if (success && status === 'signedIn') {
        toast('Signed in')
      }

      if (success && status !== 'signedIn') {
        useAuth.getState().setNotice(NO_SESSION)

        navigate('/welcome', {
          replace: true,
        })
      }
    }

    void initialize()

    return () => {
      active = false
    }
  }, [navigate])
}