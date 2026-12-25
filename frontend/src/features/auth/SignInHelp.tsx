// Small help box for sign-in trouble: what went wrong and what to do.
const TOPICS = [
  ['The code did not arrive', 'Check Spam and All Mail. Wait one minute, then ask for a new code. Make sure the email is spelled correctly.'],
  ['I signed up with Google', 'A Google account has no Hopomo password, so no reset code is sent. Use Continue with Google.'],
  ['The code is invalid or expired', 'A code works for 5 minutes and allows 5 tries. Ask for a new code and use the newest email.'],
  ['Wrong email or password', 'Tap the eye icon to check what you typed. Your browser may have filled in an old password. Or reset it.'],
  ['Cannot reach the server', 'Check your internet connection, wait a moment and try again.'],
]

export default function SignInHelp() {
  return (
    <details className="signin-help">
      <summary>Help</summary>
      {TOPICS.map(([problem, fix]) => (
        <details key={problem}>
          <summary>{problem}</summary>
          <p className="muted">{fix}</p>
        </details>
      ))}
    </details>
  )
}
