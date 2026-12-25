// Top of Home, Relay and Snips: logo, wordmark, search and optional extra buttons.
// On wide screens the logo lives in the sidebar and search in the top bar, so only the extras remain.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import Logo from '../../shared/components/Logo'
import { usePulse } from '../../shared/hooks/usePulse'
import { SearchIcon } from '../../shared/icons/icons'

export default function AppHeader({ children, overlay = false }: { children?: ReactNode; overlay?: boolean }) {
  const [on, pulse] = usePulse(350)
  return (
    <header className={overlay ? 'app-header overlay' : 'app-header'}>
      <Link to="/" className="brand" aria-label="Hopomo home"><Logo size={34} label /></Link>
      <span className="grow" />
      <div className="header-actions">
        {children}
        <Link to="/search" className="icon-button header-search" aria-label="Search" onPointerDown={pulse}><SearchIcon size={26} fresh={on} /></Link>
      </div>
    </header>
  )
}
