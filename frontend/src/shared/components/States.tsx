import type { ReactNode } from 'react'
import { WifiOff } from 'lucide-react'
import Logo from './Logo'
import './states.css'

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="state">
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action}
    </div>
  )
}

export function Skeleton() {
  return (
    <div className="page" role="status" aria-label="Loading">
      {[0, 1, 2].map((i) => <div key={i} className="skeleton" />)}
    </div>
  )
}

export function LoadFailed({ offline, onRetry }: { offline: boolean; onRetry: () => void }) {
  return (
    <div className="state full">
      <Logo size={72} />
      <h2>{offline ? "You're offline" : 'Something went wrong'}</h2>
      <p>{offline ? 'Check your connection, then try again.' : 'Hopomo could not load.'}</p>
      <button className="button primary" onClick={onRetry}>Try again</button>
    </div>
  )
}

export function OfflineBanner({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="offline" role="status">
      <WifiOff size={16} aria-hidden="true" />
      <span>You're offline. Showing what is already loaded.</span>
      <button className="link" onClick={onRetry}>Retry</button>
    </div>
  )
}