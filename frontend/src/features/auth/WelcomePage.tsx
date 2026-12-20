// First screen for someone who is not signed in: Google, email, or look around as a guest.
// Also reached from Settings when a guest decides to sign in.
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Mail } from 'lucide-react'
import Logo from '../../shared/components/Logo'
import Tabs from '../../shared/components/Tabs'
import { googleSignInUrl } from '../../shared/services/authApi'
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

function EmailForm({ onBack }: { onBack: () => void }) {
  const { signIn, signUp } = useAuth()
  const [tab, setTab] = useState<(typeof tabs)[number]>('Sign in')
  const [identifier, setIdentifier] = useState('')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const creating = tab === 'Create account'

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    const problem = creating
      ? await signUp({ username, displayName, email, password })
      : await signIn(identifier, password)
    // On success the app moves on by itself, so only a problem needs showing.
    if (problem) setError(problem)
    setBusy(false)
  }

  return (
    <form className="welcome-form" onSubmit={submit} noValidate>
      <div className="row">
        <button type="button" className="icon-button" aria-label="Back" onClick={onBack}><ArrowLeft size={22} /></button>
        <Tabs label="Account" options={tabs} value={tab} variant="pills" onChange={(v) => { setTab(v); setError('') }} />
      </div>

      {creating ? (
        <>
          <label className="field"><span>Display name</span>
            <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoComplete="name" maxLength={50} required />
          </label>
          <label className="field"><span>Username</span>
            <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={24} required />
            <span className="faint">3 to 24 letters, numbers or underscores.</span>
          </label>
          <label className="field"><span>Email</span>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </label>
        </>
      ) : (
        <label className="field"><span>Email or username</span>
          <input className="input" value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} required />
        </label>
      )}

      <label className="field"><span>Password</span>
        <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={creating ? 'new-password' : 'current-password'} required />
        {creating && <span className="faint">At least 8 characters.</span>}
      </label>

      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="button primary" disabled={busy}>{busy ? 'Please wait…' : creating ? 'Create account' : 'Sign in'}</button>
    </form>
  )
}

export default function WelcomePage() {
  const navigate = useNavigate()
  const { notice, setNotice, continueAsGuest } = useAuth()
  const [view, setView] = useState<'choose' | 'email'>('choose')

  function guest() {
    continueAsGuest()
    navigate('/', { replace: true })
  }

  return (
    <main className="welcome">
      <div className="welcome-card" key={view}>
        <header className="welcome-head">
          <Logo size={56} />
          <h1>Welcome to HOPOMO</h1>
          <p className="muted">Sign in to keep your activity with your account, or look around first.</p>
        </header>

        {notice && <p className="error" role="alert">{notice}</p>}

        {view === 'choose' ? (
          <div className="welcome-actions">
            <a className="button" href={googleSignInUrl}><GoogleMark />Continue with Google</a>
            <button type="button" className="button primary" onClick={() => { setNotice(''); setView('email') }}><Mail size={18} />Continue with email</button>
            <button type="button" className="button ghost" onClick={guest}>Continue as guest</button>
            <p className="faint">As a guest you can browse. You can sign in any time from Settings.</p>
          </div>
        ) : (
          <EmailForm onBack={() => setView('choose')} />
        )}
      </div>
    </main>
  )
}
