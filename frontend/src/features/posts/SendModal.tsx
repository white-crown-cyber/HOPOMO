// "Send" = send this post to someone in Relay.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Avatar from '../../shared/components/Avatar'
import BottomSheet from '../../shared/components/BottomSheet'
import { useConversations, useUsers } from '../../shared/store/appStore'
import { useRelay } from '../../shared/store/relayStore'

export default function SendModal({ postId, onClose }: { postId: string; onClose: () => void }) {
  const everyone = useUsers()
  // Crews I may write in come first, then people.
  const crews = useConversations().filter((c) => c.crew?.canSend)
  const users = [
    ...crews.map((c) => ({ ...everyone[0], id: c.userId, name: c.crew!.name, handle: '', avatar: c.crew!.photo, verified: false })),
    ...everyone.slice(1), // everyone but me, who comes first
  ]
  const send = useRelay((s) => s.send)
  const [sent, setSent] = useState<string[]>([])
  const navigate = useNavigate()
  return (
    <BottomSheet title="Send in Relay" onClose={onClose}>
      <ul className="list send-list">
        {users.map((u) => (
          <li key={u.id} className="row">
            <Avatar user={u} size={40} story="off" />
            <span className="grow"><strong>{u.name}</strong><span className="muted"> {u.handle ? `@${u.handle}` : 'Crew'}</span></span>
            <button className={sent.includes(u.id) ? 'button' : 'button primary'} disabled={sent.includes(u.id)}
              onClick={async () => {
                setSent((list) => [...list, u.id])
                if (!(await send(u.id, '', postId))) setSent((list) => list.filter((x) => x !== u.id))
              }}>{sent.includes(u.id) ? 'Sent' : 'Send'}</button>
          </li>
        ))}
      </ul>
      {sent.length > 0 && <button className="link" onClick={() => navigate('/relay')}>Open Relay</button>}
    </BottomSheet>
  )
}
