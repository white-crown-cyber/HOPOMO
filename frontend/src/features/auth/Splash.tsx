import Logo from '../../shared/components/Logo'
import './welcome.css'

export default function Splash() {
  return (
    <div
      className="splash"
      role="status"
      aria-live="polite"
    >
      <div className="splash-inner">
        {/* The mark is decorative while the page is still loading. */}
        <span
          className="splash-logo"
          aria-hidden="true"
        >
          <Logo size={56} />
        </span>

        {/* A single thin line, not a fake progress bar. */}
        <span
          className="splash-status"
          aria-hidden="true"
        >
          <span className="splash-status__track">
            <span className="splash-status__bar" />
          </span>
        </span>

        <span className="sr-only">
          Loading Hopomo
        </span>
      </div>
    </div>
  )
}