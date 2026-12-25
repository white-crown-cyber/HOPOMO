// Forgot password: ask for a code by email, then choose a new password with it.
import { ArrowLeft, Eye, EyeOff } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { forgotPassword, resetPassword } from '../../shared/services/authApi'
import SignInHelp from './SignInHelp'
import './welcome.css'

export default function ForgotPasswordPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [step, setStep] = useState<'email' | 'code' | 'done'>('email')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    const problem = step === 'email'
      ? await forgotPassword(email.trim())
      : await resetPassword(email.trim(), code, password)
    setBusy(false)
    if (problem) return setError(problem)
    setStep(step === 'email' ? 'code' : 'done')
  }

  return (
    <main className="reset-page">
      <button type="button" className="icon-button" aria-label="Back to sign in" onClick={() => navigate('/welcome')}>
        <ArrowLeft size={22} />
      </button>
      <h1>{step === 'done' ? 'Password changed' : 'Reset password'}</h1>

      {step === 'done' ? (
        <>
          <p className="muted">Sign in with your new password.</p>
          <button className="button primary" onClick={() => navigate('/welcome')}>Go to sign in</button>
        </>
      ) : (
        <form onSubmit={submit} className="reset-form">
          {step === 'email' ? (
            <label className="field">
              <span>Email</span>
              <input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
          ) : (
            <>
              <p className="muted">If {email.trim()} has a password account, a 6-digit code is on its way. It works for 5 minutes.</p>
              <label className="field">
                <span>Code</span>
                <input className="input" required inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
              </label>
              <label className="field">
                <span>New password</span>
                <span className="password-box">
                  <input className="input" required minLength={8} type={show ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
                  <button type="button" className="icon-button password-toggle" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>
                    {show ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </span>
                <span className="faint">At least 8 characters.</span>
              </label>
            </>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="button primary" disabled={busy || (step === 'code' && code.length !== 6)}>
            {busy ? 'Please wait…' : step === 'email' ? 'Send code' : 'Change password'}
          </button>
          {step === 'code' && (
            <button type="button" className="button" disabled={busy} onClick={() => { setStep('email'); setCode(''); setError('') }}>
              Send a new code
            </button>
          )}
        </form>
      )}

      {step !== 'done' && <SignInHelp />}
    </main>
  )
}
