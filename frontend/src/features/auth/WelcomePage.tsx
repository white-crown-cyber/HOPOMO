// First screen for someone who is not signed in: Google, email, or look around as a guest.
// Also reached from Settings when a guest decides to sign in.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Mail } from 'lucide-react'
import Logo from '../../shared/components/Logo'
import Tabs from '../../shared/components/Tabs'
import { checkServer, googleSignInUrl, NETWORK_MESSAGE } from '../../shared/services/authApi'
import { useAuth } from '../../shared/store/authStore'
import './welcome.css'

function GoogleMark() {
  // Google's standard "G". Colours must stay as they are.
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

const tabs = ['Sign in', 'Create account'] as const
type Field = 'identifier' | 'displayName' | 'username' | 'email' | 'password'
type Problem = { field: Field; message: string }

// Quick checks on this device so obvious mistakes do not wait for the server. The server checks again.
function check(creating: boolean, v: Record<Field, string>): Problem | null {
  if (creating) {
    const name = v.displayName.trim()
    if (name.length < 2 || name.length > 50) return { field: 'displayName', message: 'Display name must be 2 to 50 characters.' }
    if (!/^[A-Za-z0-9_]{3,24}$/.test(v.username.trim())) return { field: 'username', message: 'Username must be 3 to 24 letters, numbers or underscores.' }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) return { field: 'email', message: 'Enter a valid email address.' }
    if (v.password.length < 8) return { field: 'password', message: 'Password must be at least 8 characters.' }
    if (new TextEncoder().encode(v.password).length > 72) return { field: 'password', message: 'Password cannot be longer than 72 bytes.' }
    return null
  }
  if (!v.identifier.trim()) return { field: 'identifier', message: 'Enter your email or username.' }
  if (!v.password) return { field: 'password', message: 'Enter your password.' }
  return null
}

function EmailForm({ onBack }: { onBack: () => void }) {
  const { signIn, signUp } = useAuth()
  const [tab, setTab] = useState<(typeof tabs)[number]>('Sign in')
  const [values, setValues] = useState<Record<Field, string>>({ identifier: '', displayName: '', username: '', email: '', password: '' })
  const [problem, setProblem] = useState<Problem | null>(null)
  const [busy, setBusy] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const creating = tab === 'Create account'

  const set = (field: Field) => (event: { target: { value: string } }) => {
    setValues((old) => ({ ...old, [field]: event.target.value }))
    if (problem?.field === field) setProblem(null)
  }
  const invalid = (field: Field) => problem?.field === field

  // Put the cursor in the first field, but only where there is a real keyboard (not on phones).
  useEffect(() => {
    if (!window.matchMedia('(hover: hover)').matches) return
    form.current?.querySelector<HTMLInputElement>('input')?.focus()
  }, [tab])

  function focusField(field: Field) {
    form.current?.querySelector<HTMLInputElement>(`[name="${field}"]`)?.focus()
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return

    const found = check(creating, values)
    if (found) {
      setProblem(found)
      focusField(found.field)
      return
    }

    setBusy(true)
    setProblem(null)
    const message = creating
      ? await signUp({ username: values.username.trim(), displayName: values.displayName.trim(), email: values.email.trim(), password: values.password })
      : await signIn(values.identifier.trim(), values.password)
    // On success the app moves on by itself, so only a problem needs showing.
    if (message) {
      setProblem({ field: 'password', message })
      setBusy(false)
    }
  }

  const describedBy = problem ? 'welcome-problem' : undefined

  return (
    <form ref={form} className="welcome-form" onSubmit={submit} noValidate>
      <div className="row">
        <button type="button" className="icon-button" aria-label="Back" onClick={onBack}><ArrowLeft size={22} /></button>
        <Tabs label="Account" options={tabs} value={tab} variant="pills" onChange={(v) => { setTab(v); setProblem(null) }} />
      </div>

      <div className="welcome-fields" key={tab}>
        {creating ? (
          <>
            <label className="field"><span>Display name</span>
              <input className="input" name="displayName" value={values.displayName} onChange={set('displayName')} autoComplete="name" maxLength={50} aria-invalid={invalid('displayName')} aria-describedby={invalid('displayName') ? describedBy : undefined} />
            </label>
            <label className="field"><span>Username</span>
              <input className="input" name="username" value={values.username} onChange={set('username')} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={24} aria-invalid={invalid('username')} aria-describedby={invalid('username') ? describedBy : undefined} />
              <span className="faint">3 to 24 letters, numbers or underscores.</span>
            </label>
            <label className="field"><span>Email</span>
              <input className="input" name="email" type="email" value={values.email} onChange={set('email')} autoComplete="email" autoCapitalize="none" spellCheck={false} aria-invalid={invalid('email')} aria-describedby={invalid('email') ? describedBy : undefined} />
            </label>
          </>
        ) : (
          <label className="field"><span>Email or username</span>
            <input className="input" name="identifier" value={values.identifier} onChange={set('identifier')} autoComplete="username" autoCapitalize="none" spellCheck={false} aria-invalid={invalid('identifier')} aria-describedby={invalid('identifier') ? describedBy : undefined} />
          </label>
        )}

        <label className="field"><span>Password</span>
          <input className="input" name="password" type="password" value={values.password} onChange={set('password')} autoComplete={creating ? 'new-password' : 'current-password'} aria-invalid={invalid('password')} aria-describedby={invalid('password') ? describedBy : undefined} />
          {creating && <span className="faint">At least 8 characters.</span>}
        </label>
      </div>

      {problem && <p id="welcome-problem" className="error welcome-message" role="alert">{problem.message}</p>}
      <button type="submit" className="button primary" disabled={busy}>{busy ? 'Please wait…' : creating ? 'Create account' : 'Sign in'}</button>
    </form>
  )
}

export default function WelcomePage() {
  const navigate = useNavigate()
  const { notice, setNotice, continueAsGuest } = useAuth()
  const [view, setView] = useState<'choose' | 'email'>('choose')
  const [opening, setOpening] = useState(false)

  // Coming back with the browser's Back button from Google restores this page as it was, so reset the button.
  useEffect(() => {
    const reset = (event: PageTransitionEvent) => { if (event.persisted) setOpening(false) }
    window.addEventListener('pageshow', reset)
    return () => window.removeEventListener('pageshow', reset)
  }, [])

  function guest() {
    continueAsGuest()
    navigate('/', { replace: true })
  }

  async function google() {
    if (opening) return
    setOpening(true)
    setNotice('')
    // If the server is off, say so here instead of leaving for the browser's "cannot be reached" page.
    if (!(await checkServer())) {
      setNotice(NETWORK_MESSAGE)
      setOpening(false)
      return
    }
    window.location.assign(googleSignInUrl)
  }

  return (
    <main className="welcome">
      <div className="welcome-card">
        <header className="welcome-head">
          <Logo size={56} />
          <h1>Welcome to HOPOMO</h1>
          <p className="muted">Sign in to keep your activity with your account, or look around first.</p>
        </header>

        {notice && <p className="error welcome-message" role="alert">{notice}</p>}

        {view === 'choose' ? (
          <div className="welcome-actions" key="choose">
            <button type="button" className="button" onClick={() => void google()} disabled={opening}>
              <GoogleMark />{opening ? 'Opening Google…' : 'Continue with Google'}
            </button>
            <button type="button" className="button primary" onClick={() => { setNotice(''); setView('email') }}><Mail size={18} />Continue with email</button>
            <button type="button" className="button ghost" onClick={guest}>Continue as guest</button>
            <p className="faint">As a guest you can browse. You can sign in any time from Settings.</p>
          </div>
        ) : (
          <EmailForm key="email" onBack={() => setView('choose')} />
        )}
      </div>
    </main>
  )
}
