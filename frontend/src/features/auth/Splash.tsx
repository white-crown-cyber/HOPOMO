// Shown for a moment while the app asks the server who is signed in.
import Logo from '../../shared/components/Logo'
import './welcome.css'

export default function Splash() {
  return (
    <div className="splash" role="status" aria-label="Loading">
      <Logo size={56} />
    </div>
  )
}
