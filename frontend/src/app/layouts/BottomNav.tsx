import { useScrollHide } from '../../shared/hooks/useScrollHide'
import QuickCreate from '../../features/create/QuickCreate'
import NavItem from './NavItem'
import { navItems } from './navItems'

export default function BottomNav() {
  const hidden = useScrollHide()

  return (
    <nav className={`bottom-nav${hidden ? ' hidden' : ''}`} aria-label="Main navigation">
      {navItems.slice(0, 2).map((item) => <NavItem key={item.to} {...item} />)}
      <QuickCreate />
      {navItems.slice(2).map((item) => <NavItem key={item.to} {...item} />)}
    </nav>
  )
}