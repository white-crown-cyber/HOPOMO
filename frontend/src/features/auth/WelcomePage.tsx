import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react'

import { useNavigate } from 'react-router-dom'
import { Eye, EyeOff, ArrowLeft, Mail } from 'lucide-react'

import Logo from '../../shared/components/Logo'
import Tabs from '../../shared/components/Tabs'

import {
  checkServer,
  googleSignInUrl,
  NETWORK_MESSAGE,
} from '../../shared/services/authApi'

import { useAuth } from '../../shared/store/authStore'

import SignInHelp from './SignInHelp'
import './welcome.css'

// Google logo
function GoogleMark() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 48 48"
      aria-hidden="true"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  )
}

// Authentication tabs
const tabs = ['Sign in', 'Create account'] as const

type AuthTab = (typeof tabs)[number]

type Field =
  | 'identifier'
  | 'displayName'
  | 'username'
  | 'email'
  | 'password'

type FormValues = Record<Field, string>

interface Problem {
  field: Field
  message: string
}

const initialValues: FormValues = {
  identifier: '',
  displayName: '',
  username: '',
  email: '',
  password: '',
}

// Client-side validation
function validate(
  creating: boolean,
  values: FormValues
): Problem | null {
  if (creating) {
    const displayName = values.displayName.trim()
    const username = values.username.trim()
    const email = values.email.trim()

    if (
      displayName.length < 2 ||
      displayName.length > 50
    ) {
      return {
        field: 'displayName',
        message:
          'Display name must be 2 to 50 characters.',
      }
    }

    if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) {
      return {
        field: 'username',
        message:
          'Username must be 3 to 24 letters, numbers or underscores.',
      }
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return {
        field: 'email',
        message: 'Enter a valid email address.',
      }
    }

    if (values.password.length < 8) {
      return {
        field: 'password',
        message:
          'Password must be at least 8 characters.',
      }
    }

    if (
      new TextEncoder().encode(values.password).length >
      72
    ) {
      return {
        field: 'password',
        message:
          'Password cannot be longer than 72 bytes.',
      }
    }

    return null
  }

  if (!values.identifier.trim()) {
    return {
      field: 'identifier',
      message: 'Enter your email or username.',
    }
  }

  if (!values.password) {
    return {
      field: 'password',
      message: 'Enter your password.',
    }
  }

  return null
}

// Email authentication form
function EmailForm({
  onBack,
}: {
  onBack: () => void
}) {
  const [showPassword, setShowPassword] = useState(false)
  const signIn = useAuth((state) => state.signIn)
  const signUp = useAuth((state) => state.signUp)
  const navigate = useNavigate()

  const [tab, setTab] = useState<AuthTab>('Sign in')

  const [values, setValues] =
    useState<FormValues>(initialValues)

  const [problem, setProblem] =
    useState<Problem | null>(null)

  const [busy, setBusy] = useState(false)

  const form = useRef<HTMLFormElement>(null)

  const creating = tab === 'Create account'

  // Update input state
  const updateField =
    (field: Field) =>
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value

      setValues((previous) => ({
        ...previous,
        [field]: value,
      }))

      if (problem?.field === field) {
        setProblem(null)
      }
    }

  const invalid = (field: Field) =>
    problem?.field === field

  // Focus first field on desktop
  useEffect(() => {
    if (
      !window.matchMedia('(hover: hover)').matches
    ) {
      return
    }

    form.current
      ?.querySelector<HTMLInputElement>('input')
      ?.focus()
  }, [tab])

  function focusField(field: Field) {
    form.current
      ?.querySelector<HTMLInputElement>(
        `[name="${field}"]`
      )
      ?.focus()
  }

  // Submit authentication
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (busy) return

    const validationError = validate(
      creating,
      values
    )

    if (validationError) {
      setProblem(validationError)
      focusField(validationError.field)
      return
    }

    setBusy(true)
    setProblem(null)

    try {
      const message = creating
        ? await signUp({
            username: values.username.trim(),
            displayName: values.displayName.trim(),
            email: values.email.trim(),
            password: values.password,
          })
        : await signIn(
            values.identifier.trim(),
            values.password
          )

      if (message) {
        setProblem({
          field: 'password',
          message,
        })
      } else if (creating) {
        // Registration successful — navigate to email verification page
        navigate('/verify-email', { replace: true })
      }
    } catch {
      setProblem({
        field: 'password',
        message: NETWORK_MESSAGE,
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      ref={form}
      className="welcome-form"
      onSubmit={submit}
      noValidate
      aria-busy={busy}
    >
      <div className="row">
        <button
          type="button"
          className="icon-button"
          aria-label="Back"
          onClick={onBack}
          disabled={busy}
        >
          <ArrowLeft size={22} />
        </button>

        <Tabs
          label="Account"
          options={tabs}
          value={tab}
          variant="pills"
          onChange={(value) => {
            if (busy) return

            setTab(value as AuthTab)
            setProblem(null)
          }}
        />
      </div>

      <div
        className="welcome-fields"
        key={tab}
      >
        {creating ? (
          <>
            <label className="field">
              <span>Display name</span>

              <input
                className="input"
                name="displayName"
                value={values.displayName}
                onChange={updateField('displayName')}
                autoComplete="name"
                maxLength={50}
                disabled={busy}
                aria-invalid={invalid('displayName')}
                aria-describedby={
                  invalid('displayName')
                    ? 'welcome-problem'
                    : undefined
                }
              />
            </label>

            <label className="field">
              <span>Username</span>

              <input
                className="input"
                name="username"
                value={values.username}
                onChange={updateField('username')}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={24}
                disabled={busy}
                aria-invalid={invalid('username')}
                aria-describedby={
                  invalid('username')
                    ? 'welcome-problem'
                    : undefined
                }
              />

              <span className="faint">
                3 to 24 letters, numbers or underscores.
              </span>
            </label>

            <label className="field">
              <span>Email</span>

              <input
                className="input"
                name="email"
                type="email"
                value={values.email}
                onChange={updateField('email')}
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                disabled={busy}
                aria-invalid={invalid('email')}
                aria-describedby={
                  invalid('email')
                    ? 'welcome-problem'
                    : undefined
                }
              />
            </label>
          </>
        ) : (
          <label className="field">
            <span>Email or username</span>

            <input
              className="input"
              name="identifier"
              value={values.identifier}
              onChange={updateField('identifier')}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              disabled={busy}
              aria-invalid={invalid('identifier')}
              aria-describedby={
                invalid('identifier')
                  ? 'welcome-problem'
                  : undefined
              }
            />
          </label>
        )}

        <label className="field">
          <span>Password</span>

          <span className="password-box">
          <input
            className="input"
            name="password"
            type={showPassword ? 'text' : 'password'}
            value={values.password}
            onChange={updateField('password')}
            autoComplete={
              creating
                ? 'new-password'
                : 'current-password'
            }
            disabled={busy}
            aria-invalid={invalid('password')}
            aria-describedby={
              invalid('password')
                ? 'welcome-problem'
                : undefined
            }
          />
          <button
            type="button"
            className="icon-button password-toggle"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            aria-pressed={showPassword}
            onClick={() => setShowPassword(!showPassword)}
          >
            {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
          </span>

          {creating && (
            <span className="faint">
              At least 8 characters.
            </span>
          )}
        </label>

        {!creating && (
          <button type="button" className="forgot-link" onClick={() => navigate('/forgot-password')}>
            Forgot password?
          </button>
        )}
      </div>

      {problem && (
        <p
          id="welcome-problem"
          className="error welcome-message"
          role="alert"
        >
          {problem.message}
        </p>
      )}

      <button
        type="submit"
        className="button primary"
        disabled={busy}
      >
        {busy
          ? 'Please wait…'
          : creating
          ? 'Create account'
          : 'Sign in'}
      </button>

      <SignInHelp />
    </form>
  )
}

// Main Welcome Screen
export default function WelcomePage() {
  const navigate = useNavigate()

  const notice = useAuth((state) => state.notice)
  const setNotice = useAuth((state) => state.setNotice)
  const continueAsGuest = useAuth(
    (state) => state.continueAsGuest
  )

  const [view, setView] =
    useState<'choose' | 'email'>('choose')

  const [opening, setOpening] = useState(false)

  // Restore button state after browser back
  useEffect(() => {
    const reset = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setOpening(false)
      }
    }

    window.addEventListener('pageshow', reset)

    return () => {
      window.removeEventListener('pageshow', reset)
    }
  }, [])

  // Guest mode
  function guest() {
    continueAsGuest()

    navigate('/', {
      replace: true,
    })
  }

  // Google authentication
  async function google() {
    if (opening) return

    setOpening(true)
    setNotice('')

    try {
      const online = await checkServer()

      if (!online) {
        setNotice(NETWORK_MESSAGE)
        setOpening(false)
        return
      }

      window.location.assign(googleSignInUrl)
    } catch {
      setNotice(NETWORK_MESSAGE)
      setOpening(false)
    }
  }

  return (
    <main className="welcome">
      <div className="welcome-card">
        <header className="welcome-head">
          <Logo size={56} />

          <h1>Welcome to Hopomo</h1>

          <p className="muted">
            Sign in to keep your activity with your
            account, or look around first.
          </p>
        </header>

        {notice && (
          <p
            className="error welcome-message"
            role="alert"
          >
            {notice}
          </p>
        )}

        {view === 'choose' ? (
          <div
            className="welcome-actions"
            key="choose"
          >
            <button
              type="button"
              className="button"
              onClick={() => void google()}
              disabled={opening}
            >
              <GoogleMark />

              {opening
                ? 'Opening Google…'
                : 'Continue with Google'}
            </button>

            <button
              type="button"
              className="button primary"
              disabled={opening}
              onClick={() => {
                setNotice('')
                setView('email')
              }}
            >
              <Mail size={18} />

              Continue with email
            </button>

            <button
              type="button"
              className="button ghost"
              disabled={opening}
              onClick={guest}
            >
              Continue as guest
            </button>

            <p className="faint">
              As a guest you can browse.
              You can sign in any time from Settings.
            </p>
          </div>
        ) : (
          <EmailForm
            key="email"
            onBack={() => setView('choose')}
          />
        )}
      </div>
    </main>
  )
}