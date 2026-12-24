// Signature Visits: sample data until there is a server. Only the owner can open this.
import { Link } from 'react-router-dom'
import Avatar from '../../shared/components/Avatar'
import Modal from '../../shared/components/Modal'
import { useApp, useUsers } from '../../shared/store/appStore'
import { timeAgoLong } from '../../shared/utils/format'

export default function VisitsModal({ onClose }: { onClose: () => void }) {
  const visitors = useApp((s) => s.data!.visitors)
  const users = useUsers()
  return (
    <Modal title="Signature Visits" onClose={onClose}>
      <p className="muted">People who recently opened your Signature. Only you can see this.</p>
      <ul className="list">
        {visitors.map((v, i) => {
          const u = users.find((x) => x.id === v.userId)!
          return (
            <li key={i} className="row person">
              <Avatar user={u} size={40} />
              <Link className="grow" to={`/signature/${u.id}`} onClick={onClose}><strong>{u.name}</strong> <span className="muted">@{u.handle}</span></Link>
              <span className="muted">{timeAgoLong(v.at)}</span>
            </li>
          )
        })}
      </ul>
      <p className="muted">Sample list for this preview. Real visits need a server.</p>
    </Modal>
  )
}
