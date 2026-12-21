import Logo from '../../shared/components/Logo'
import './welcome.css'

export default function Splash() {
  return (
    <div
      className="splash"
      role="status"
      aria-label="Loading HOPOMO"
      aria-live="polite"
    >
      <Logo size={56} />
    </div>
  )
}