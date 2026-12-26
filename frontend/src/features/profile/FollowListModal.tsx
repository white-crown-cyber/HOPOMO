// Who follows this person, or whom they follow.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Avatar from '../../shared/components/Avatar'
import Modal from '../../shared/components/Modal'
import VerifiedBadge from '../../shared/components/VerifiedBadge'
import { fetchFollows, type ApiPerson } from '../../shared/services/socialApi'
import { useMe } from '../../shared/store/appStore'
import { toUser, useRemoteAuthors } from '../../shared/store/remoteAuthors'

export default function FollowListModal({ userId, kind, onClose }: { userId: string; kind: 'followers' | 'following'; onClose: () => void }) {
  const me = useMe()
  const [people, setPeople] = useState<ApiPerson[]>()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    fetchFollows(userId, kind)
      .then((list) => { useRemoteAuthors.getState().setMany(list.map(toUser)); setPeople(list) })
      .catch(() => setFailed(true))
  }, [userId, kind])

  return (
    <Modal title={kind === 'followers' ? 'Followers' : 'Following'} onClose={onClose}>
      {failed && <p className="muted">Couldn't load this list. Close and try again.</p>}
      {!failed && !people && <p className="muted">Loading…</p>}
      {people?.length === 0 && <p className="muted">{kind === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}</p>}
      <ul className="list">
        {people?.map((p) => (
          <li key={p.id} className="row person">
            <Avatar user={toUser(p)} size={40} />
            <Link className="grow" to={p.id === me.id ? '/signature' : `/signature/${p.id}`} onClick={onClose}>
              <strong>{p.displayName}{p.verified && <VerifiedBadge size={16} />}</strong> <span className="muted">@{p.username}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
