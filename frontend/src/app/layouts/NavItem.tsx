import { NavLink } from 'react-router-dom'
import { useActivation } from '../../shared/hooks/useActivation'
import { useApp, useConversations, useNotifications } from '../../shared/store/appStore'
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
            {to === '/signature' ? ready && <ActivityCount /> : null}
            {to === '/relay' ? ready && <RelayCount /> : null}
          </span>
          <span className="nav-label">{label}</span>
        </>
      )}
    </NavLink>
  )
}

// How much is waiting. Nothing is shown when there is nothing.
function Count({ value, label }: { value: number; label: string }) {
  return value > 0 ? <span className="nav-count" role="img" aria-label={`${value} ${label}`}>{value > 99 ? '99+' : value}</span> : null
}

function ActivityCount() {
  return <Count value={useNotifications().filter((n) => !n.read).length} label="new in Activity" />
}

function RelayCount() {
  return <Count value={useConversations().filter((c) => c.request || (c.unread && !c.archived)).length} label="chats waiting" />
}
