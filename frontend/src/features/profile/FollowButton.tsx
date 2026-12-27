import { useState } from 'react'
import Modal from '../../shared/components/Modal'
import { useApp, useUsers } from '../../shared/store/appStore'

// Follow / Following. Tapping Following asks before unfollowing. "compact" is the small "+" on the Snips rail.
export default function FollowButton({ userId, compact = false, chip = false, className = '' }: { userId: string; compact?: boolean; chip?: boolean; className?: string }) {
  const following = useApp((s) => s.followed.includes(userId))
  const requested = useApp((s) => s.requested.includes(userId))
  const toggle = useApp((s) => s.toggle)
  const user = useUsers().find((u) => u.id === userId)
  const [asking, setAsking] = useState(false)

  if (compact) {
    if (following || requested) return null
    return <button className="follow-plus" aria-label="Follow" onClick={() => toggle('followed', userId)}>+</button>
  }
  return (
    <>
      <button className={chip ? `follow-chip ${following || requested ? 'on' : ''}` : `button ${following || requested ? '' : 'primary'} ${className}`} aria-pressed={following || requested}
        onClick={() => (following ? setAsking(true) : toggle('followed', userId))}>
        {following ? 'Following' : requested ? 'Requested' : user?.followsMe ? 'Follow back' : 'Follow'}
      </button>
      {asking && (
        <Modal title={`Unfollow ${user?.name ?? 'this person'}?`} onClose={() => setAsking(false)}>
          <p>Their posts will leave your Following feed. You can follow again any time.</p>
          <div className="row">
            <button className="button grow" onClick={() => setAsking(false)}>Cancel</button>
            <button className="button primary grow" onClick={() => { toggle('followed', userId); setAsking(false) }}>Unfollow</button>
          </div>
        </Modal>
      )}
    </>
  )
}
