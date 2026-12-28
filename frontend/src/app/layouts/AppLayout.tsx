// The frame around every screen.
// Breakpoints: up to 767px bottom bar; 768-1199px slim icon sidebar; 1200px and up resizable sidebar.
import { useEffect, type CSSProperties } from 'react'
import { matchPath, Outlet, useLocation } from 'react-router-dom'
import { LoadFailed, OfflineBanner, Skeleton } from '../../shared/components/States'
import { Toaster } from '../../shared/components/toast'
import { useMediaQuery } from '../../shared/hooks/useMediaQuery'
import { useOnline } from '../../shared/hooks/useOnline'
import { useApp } from '../../shared/store/appStore'
import { useRelay } from '../../shared/store/relayStore'
import { useUiStore } from '../../shared/store/uiStore'
import { useStories } from '../../shared/store/storyStore'
import { useAuth } from '../../shared/store/authStore'
import { useMe } from '../../shared/store/appStore'
import StoryViewer from '../../features/stories/StoryViewer'
import '../../features/stories/stories.css'
import BottomNav from './BottomNav'
import Sidebar from './Sidebar'
import TopBar from './TopBar'
import './layout.css'

// Screens that get the bottom bar. Everything else (settings, editing, details, chats, search) has its own back navigation.
const navPaths = ['/', '/snips', '/relay', '/signature', '/signature/:userId']
const noNav = ['/signature/edit', '/signature/settings', '/signature/activity']

export default function AppLayout() {
  const mobile = useMediaQuery('(max-width: 767px)')
  const tablet = useMediaQuery('(max-width: 1199px)')
  const sidebarWidth = useUiStore((s) => s.sidebarWidth)
  const { status, load } = useApp()
  const online = useOnline()
  const { pathname } = useLocation()

  useEffect(() => { void load() }, [load, online])
  // Look for new messages often on Relay, less often elsewhere, and not at all while the app is hidden.
  const inRelay = pathname.startsWith('/relay')
  useEffect(() => {
    const check = () => { if (!document.hidden) void useRelay.getState().refresh() }
    check()
    const timer = window.setInterval(check, inRelay ? 3000 : 15000)
    document.addEventListener('visibilitychange', check)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', check) }
  }, [inRelay])

  // Story rings around pictures: checked on opening and every half minute while the app is visible.
  const signedIn = useAuth((s) => !!s.user)
  useEffect(() => {
    if (!signedIn) return
    const check = () => { if (!document.hidden) void useStories.getState().refresh() }
    check()
    const timer = window.setInterval(check, 30000)
    document.addEventListener('visibilitychange', check)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', check) }
  }, [signedIn])
  const viewing = useStories((s) => s.viewing)

  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  if (status === 'error') return <LoadFailed offline={!online} onRetry={() => void load()} />

  const showNav = mobile && navPaths.some((p) => matchPath(p, pathname)) && !noNav.includes(pathname)
  const width = tablet ? 76 : sidebarWidth
  return (
    <div className={mobile ? (showNav ? 'shell mobile with-nav' : 'shell mobile') : 'shell'} style={{ '--sidebar-w': `${width}px` } as CSSProperties}>
      {!mobile && <Sidebar compact={tablet} />}
      <div className="shell-main">
        {!online && <OfflineBanner onRetry={() => void load()} />}
        {!mobile && <TopBar />}
        <main key={pathname} className="app-main">{status === 'loading' ? <Skeleton /> : <Outlet />}</main>
      </div>
      {showNav && <BottomNav />}
      {viewing && <Viewer {...viewing} />}
      <Toaster />
    </div>
  )
}

function Viewer({ groups, start }: { groups: Parameters<typeof StoryViewer>[0]['groups']; start: number }) {
  const myId = useMe().id
  return <StoryViewer groups={groups} start={start} myId={myId} onClose={useStories.getState().close} />
}
