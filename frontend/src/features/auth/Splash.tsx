import Logo from '../../shared/components/Logo'
import './welcome.css'
import Loader from '../../shared/components/Loader'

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

        <Loader size={48} />

        <span className="sr-only">Loading Hopomo</span>
      </div>
    </div>
  )
}