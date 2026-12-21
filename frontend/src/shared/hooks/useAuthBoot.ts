// Runs once when the app opens: checks the session and reads the result of a Google sign-in from the address.
// The backend sends the browser back to "/?auth=success" or "/?auth_error=<code>".
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from '../components/toast'
import { useAuth } from '../store/authStore'

const messages: Record<string, string> = {
  invalid_state: 'Sign-in could not be verified. Please try again.',
  google_cancelled: 'Google sign-in was cancelled.',
  google_unavailable: 'Google sign-in is not available right now.',
  email_exists: 'An account with this email already exists. Sign in with that account instead.',
  google_login_failed: 'Google sign-in did not work. Please try again.',
}

const NO_SESSION =
  'Google accepted your sign-in, but this browser did not keep the session. Open the app at the same address the backend expects (localhost) and try again.'

export function useAuthBoot() {
  const navigate = useNavigate()

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const success = params.get('auth') === 'success'
    const error = params.get('auth_error')

    // Remove the result from the address so a reload does not repeat it.
    if (success || error) window.history.replaceState(null, '', window.location.pathname)

    if (error) {
      useAuth.getState().setNotice(messages[error] ?? messages.google_login_failed)
      navigate('/welcome', { replace: true })
    }

    void useAuth.getState().init().then(() => {
      const { status } = useAuth.getState()
      if (success && status === 'signedIn') toast('Signed in')
      if (success && status !== 'signedIn') {
        useAuth.getState().setNotice(NO_SESSION)
        navigate('/welcome', { replace: true })
      }
    })
  }, [navigate])
}
