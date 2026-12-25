import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Mail, Loader2 } from 'lucide-react'

import { useAuth } from '../../shared/store/authStore'
import {
  resendVerification,
  NETWORK_MESSAGE,
} from '../../shared/services/authApi'
import { toast } from '../../shared/components/toast'

import './email-verification.css'

const CODE_LENGTH = 6

export default function EmailVerificationPage() {
  const navigate = useNavigate()
  // The store's verifyEmail also reloads the account; without that the app sends us back here.
  const { user, signOut, verifyEmail } = useAuth()

  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [resendBusy, setResendBusy] = useState(false)
  const inputsRef = useRef<(HTMLInputElement | null)[]>([])

  // Countdown for resend cooldown
  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = window.setInterval(() => {
        setResendCooldown((prev) => {
          if (prev <= 1) {
            clearInterval(timer)
            return 0
          }
          return prev - 1
        })
      }, 1000)
      return () => clearInterval(timer)
    }
  }, [resendCooldown])

  // Focus first input on mount
  useEffect(() => {
    inputsRef.current[0]?.focus()
  }, [])

  // One box can receive several digits (paste, or a code suggested by the keyboard).
  function fill(index: number, digits: string) {
    const start = digits.length >= CODE_LENGTH ? 0 : index
    const next = Array.from({ length: CODE_LENGTH }, (_, i) => code[i] ?? '')
    digits.slice(0, CODE_LENGTH - start).split('').forEach((char, i) => { next[start + i] = char })
    const joined = next.join('')
    setCode(joined)
    inputsRef.current[Math.min(start + digits.length, CODE_LENGTH - 1)]?.focus()
    if (joined.length === CODE_LENGTH) void verify(joined)
  }

  function handlePaste(index: number, event: React.ClipboardEvent<HTMLInputElement>) {
    event.preventDefault()
    const digits = event.clipboardData.getData('text').replace(/\D/g, '')
    if (digits) fill(index, digits)
  }

  function handleChange(index: number, event: React.ChangeEvent<HTMLInputElement>) {
    let digits = event.target.value.replace(/\D/g, '')
    // Typing into a filled box gives "old + new": keep only the new digit.
    if (code[index] && digits.length === 2) digits = digits.replace(code[index], '')
    if (digits) return fill(index, digits)

    const next = code.split('')
    next[index] = ''
    setCode(next.join(''))
  }

  function handleKeyDown(index: number, event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace' && !code[index] && index > 0) {
      inputsRef.current[index - 1]?.focus()
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      inputsRef.current[index - 1]?.focus()
    }
    if (event.key === 'ArrowRight' && index < CODE_LENGTH - 1) {
      inputsRef.current[index + 1]?.focus()
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void verify(code)
  }

  async function verify(value: string) {
    if (busy || value.length !== CODE_LENGTH) return

    setBusy(true)
    try {
      const error = await verifyEmail(value)
      if (error) {
        toast(error)
        // Clear code on error so user can re-enter
        setCode('')
        inputsRef.current[0]?.focus()
      } else {
        toast('Email verified successfully!')
        navigate('/', { replace: true })
      }
    } catch {
      toast(NETWORK_MESSAGE)
    } finally {
      setBusy(false)
    }
  }

  async function handleResend() {
    if (resendCooldown > 0 || resendBusy) return

    setResendBusy(true)
    try {
      const error = await resendVerification()
      if (error) {
        toast(error)
      } else {
        toast('Verification code sent')
        setResendCooldown(60)
      }
    } catch {
      toast(NETWORK_MESSAGE)
    } finally {
      setResendBusy(false)
    }
  }

  function formatCooldown(seconds: number) {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m}:${s.toString().padStart(2, '0')}`
  }

  const email = user?.email ?? 'your email'

  return (
    <main className="verify-page">
      <div className="verify-card">
        <header className="verify-head">
          <button
            type="button"
            className="icon-button"
            aria-label="Back"
            onClick={() => void signOut()}
            disabled={busy || resendBusy}
          >
            <ArrowLeft size={22} />
          </button>

          <Mail size={48} className="verify-icon" />

          <h1>Verify your email</h1>
          <p className="muted">
            We sent a 6-digit code to <strong>{email}</strong>.
            Enter it below to complete your registration.
          </p>
        </header>

        <form className="verify-form" onSubmit={submit} noValidate>
          <div className="code-inputs" role="group" aria-label="Verification code">
            {Array.from({ length: CODE_LENGTH }).map((_, i) => (
              <input
                key={i}
                ref={(el) => (inputsRef.current[i] = el)}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={code[i] ?? ''}
                onChange={(e) => handleChange(i, e)}
                onKeyDown={(e) => handleKeyDown(i, e)}
                onPaste={(e) => handlePaste(i, e)}
                disabled={busy}
                autoComplete="one-time-code"
                aria-label={`Digit ${i + 1}`}
              />
            ))}
          </div>

          {busy && (
            <div className="verify-busy" aria-live="polite">
              <Loader2 size={20} className="spin" />
              <span>Verifying…</span>
            </div>
          )}

          <div className="verify-actions">
            <button
              type="button"
              className="button ghost"
              onClick={handleResend}
              disabled={resendCooldown > 0 || resendBusy}
            >
              {resendCooldown > 0 ? (
                <>
                  <span>Resend in </span>
                  <span className="cooldown">{formatCooldown(resendCooldown)}</span>
                </>
              ) : resendBusy ? (
                <>
                  <Loader2 size={16} className="spin" />
                  <span>Sending…</span>
                </>
              ) : (
                'Resend code'
              )}
            </button>

            <button
              type="submit"
              className="button primary"
              disabled={busy || code.length !== CODE_LENGTH}
            >
              {busy ? 'Verifying…' : 'Verify'}
            </button>
          </div>
        </form>

        <p className="verify-note">
          Didn't receive the code? Check your spam folder or wait a moment and
          try resending.
        </p>
      </div>
    </main>
  )
}