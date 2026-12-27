// Signature Visits. Only the owner can open this.
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import Avatar from '../../shared/components/Avatar'
import Modal from '../../shared/components/Modal'
import { useApp, useUsers } from '../../shared/store/appStore'
import { timeAgoLong } from '../../shared/utils/format'

export default function VisitsModal({ onClose }: { onClose: () => void }) {
  const visitors = useApp((s) => s.data!.visitors)
  const users = useUsers()
  const refresh = useApp((s) => s.refreshActivity)
  useEffect(() => { void refresh() }, [refresh])
  const newest = visitors[0]?.at ?? 0
  useEffect(() => { if (newest) useApp.setState((s) => ({ seenVisitAt: Math.max(s.seenVisitAt, newest) })) }, [newest])
  return (
    <Modal title="Signature Visits" onClose={onClose}>
      <p className="muted">People who recently opened your Signature. Only you can see this.</p>
      <ul className="list">
        {visitors.map((v, i) => {
          const u = users.find((x) => x.id === v.userId)
          if (!u) return null
          return (
            <li key={i} className="row person">
              <Avatar user={u} size={40} />
              <Link className="grow" to={`/signature/${u.id}`} onClick={onClose}><strong>{u.name}</strong> <span className="muted">@{u.handle}</span></Link>
              <span className="muted">{timeAgoLong(v.at)}</span>
            </li>
          )
        })}
      </ul>
      {visitors.length === 0 && <p className="muted">No visits to show yet.</p>}
    </Modal>
  )
}
