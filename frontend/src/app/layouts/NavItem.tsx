import { NavLink } from 'react-router-dom'
import { useActivation } from '../../shared/hooks/useActivation'
import { useApp, useNotifications } from '../../shared/store/appStore'
import type { navItems } from './navItems'

type Item = (typeof navItems)[number]

// The icon animates only when its tab becomes active through navigation, not on first load.
function NavIcon({ Icon, active }: { Icon: Item['Icon']; active: boolean }) {
  const fresh = useActivation(active)
  return <Icon size={26} active={active} fresh={fresh} />
}

export default function NavItem({ to, label, Icon }: Item) {
  const ready = useApp((s) => !!s.data)
  // "end" keeps Profile inactive while viewing someone else's profile (/signature/:id).
  return (
    <NavLink className="nav-item" to={to} end={to === '/' || to === '/profile' || to === '/signature'} title={label}>
      {({ isActive }) => (
        <>
          <span className="nav-icon">
            <NavIcon Icon={Icon} active={isActive} />
            {to === '/profile' || to === '/signature' ? ready && <ActivityDot /> : null}
          </span>
          <span className="nav-label">{label}</span>
        </>
      )}
    </NavLink>
  )
}

// Shows while there is unread activity.
function ActivityDot() {
  const unread = useNotifications().some((n) => !n.read)
  return unread ? <span className="badge-dot" role="img" aria-label="new activity" /> : null
}