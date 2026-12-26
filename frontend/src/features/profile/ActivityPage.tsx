import { useEffect } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import Avatar from '../../shared/components/Avatar'
import { EmptyState } from '../../shared/components/States'
import { toast } from '../../shared/components/toast'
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
  const requests = useApp((s) => s.requests)
  const answer = useApp((s) => s.answerRequest)
  const respond = (id: string, accept: boolean) => void answer(id, accept).catch(() => toast('Could not save. Check your connection.'))
  // Back goes to the previous screen; if this page was opened directly there is none, so go to the Signature page.
  const back = () => (location.key === 'default' ? navigate('/signature', { replace: true }) : navigate(-1))

  return (
    <div className="page">
      <div className="title-row">
        <button className="icon-button" aria-label="Back" onClick={back}><ArrowLeft size={22} /></button>
        <h1 className="grow title-with-icon"><BellIcon size={22} className="title-icon" /><span>Activity Center</span></h1>
        {items.some((n) => !n.read) && <button className="link" onClick={() => markRead(items.map((n) => n.id))}>Mark all read</button>}
      </div>
      {requests.length > 0 && (
        <section aria-label="Follow requests">
          <h2>Follow requests</h2>
          <ul className="list">
            {requests.map((id) => {
              const user = users.find((u) => u.id === id)
              if (!user) return null
              return (
                <li key={id} className="row request-row">
                  <Link to={`/signature/${id}`}><Avatar user={user} /></Link>
                  <span className="grow"><strong>{user.name}</strong> <span className="muted">@{user.handle}</span></span>
                  <button className="button primary" onClick={() => respond(id, true)}>Accept</button>
                  <button className="button" onClick={() => respond(id, false)}>Decline</button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      {items.length === 0 && requests.length === 0 && <EmptyState title="Nothing new">Follows, likes and comments will appear here.</EmptyState>}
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
