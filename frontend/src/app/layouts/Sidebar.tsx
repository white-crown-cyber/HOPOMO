// Desktop and tablet navigation. Drag or use arrow keys on the right edge to resize; double-click resets.
import type { KeyboardEvent, PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import QuickCreate from '../../features/create/QuickCreate'
import Logo from '../../shared/components/Logo'
import { SIDEBAR, useUiStore } from '../../shared/store/uiStore'
import NavItem from './NavItem'
import { navItems } from './navItems'

export default function Sidebar({ compact }: { compact: boolean }) {
  const { sidebarWidth, setSidebarWidth } = useUiStore()
  const narrow = compact || sidebarWidth < 150

  function drag(event: PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) setSidebarWidth(event.clientX)
  }

  function keys(event: KeyboardEvent) {
    if (event.key === 'ArrowLeft') setSidebarWidth(sidebarWidth - 16)
    if (event.key === 'ArrowRight') setSidebarWidth(sidebarWidth + 16)
  }

  return (
    <aside className={narrow ? 'sidebar narrow' : 'sidebar'}>
      <Link to="/" className="sidebar-logo" aria-label="HOPOMO home">
        <Logo size={34} label={!narrow} />
      </Link>
      <nav aria-label="Main navigation">
        {navItems.map((item) => <NavItem key={item.to} {...item} />)}
      </nav>
      <div className="sidebar-create"><QuickCreate /></div>
      {!compact && (
        <div
          className="resize-handle"
          role="separator"
          tabIndex={0}
          aria-label="Resize sidebar"
          aria-orientation="vertical"
          aria-valuemin={SIDEBAR.min}
          aria-valuemax={SIDEBAR.max}
          aria-valuenow={Math.round(sidebarWidth)}
          onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId) }}
          onPointerMove={drag}
          onKeyDown={keys}
          onDoubleClick={() => setSidebarWidth(SIDEBAR.default)}
        />
      )}
    </aside>
  )
}