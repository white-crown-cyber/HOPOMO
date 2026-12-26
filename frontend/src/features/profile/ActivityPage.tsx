import { useEffect } from 'react'
import { ArrowLeft } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import Avatar from '../../shared/components/Avatar'
import { EmptyState } from '../../shared/components/States'
import { BellIcon } from '../../shared/icons/icons'
import { useApp, useNotifications, useUsers } from '../../shared/store/appStore'
import { timeAgo } from '../../shared/utils/format'
import './profile.css'

export default function ActivityPage() {
  const items = useNotifications()
  const users = useUsers()
  const markRead = useApp((s) => s.markNotesRead)
  const navigate = useNavigate()
  const refresh = useApp((s) => s.refreshActivity)
  useEffect(() => { void refresh() }, [refresh])
  const location = useLocation()
  // Back goes to the previous screen; if this page was opened directly there is none, so go to the Signature page.
  const back = () => (location.key === 'default' ? navigate('/signature', { replace: true }) : navigate(-1))

  return (
    <div className="page">
      <div className="title-row">
        <button className="icon-button" aria-label="Back" onClick={back}><ArrowLeft size={22} /></button>
        <h1 className="grow title-with-icon"><BellIcon size={22} className="title-icon" /><span>Activity Center</span></h1>
        {items.some((n) => !n.read) && <button className="link" onClick={() => markRead(items.map((n) => n.id))}>Mark all read</button>}
      </div>
      {items.length === 0 && <EmptyState title="Nothing new">Follows, likes and comments will appear here.</EmptyState>}
      <ul className="list">
        {items.map((n) => {
          const user = users.find((u) => u.id === n.userId)
          if (!user) return null
          return (
            <li key={n.id}>
              <button className="activity row" onClick={() => { markRead([n.id]); navigate(n.link) }}>
                <Avatar user={user} />
                <span className="grow"><strong>{user.name}</strong> {n.text} <span className="muted">{timeAgo(n.createdAt)}</span></span>
                {!n.read && <span className="badge-dot" role="img" aria-label="unread" />}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
