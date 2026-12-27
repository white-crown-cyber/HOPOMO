import { useState } from 'react'
import type { User } from '../types/models'

// Falls back to initials when there is no picture or it fails to load. "ring" marks people you are Bonded with.
export default function Avatar({
  user,
  size = 40,
  ring = false,
  className
}: { user: User; size?: number; ring?: boolean; className?: string }) {
  const [failed, setFailed] = useState<string>()
  const initials = user.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  return (
    <span
      className={`avatar${ring ? ' ring' : ''}${className ? ' ' + className : ''}`}
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      aria-hidden="true"
    >
      {user.avatar && failed !== user.avatar ? (
        <img src={user.avatar} alt="" onError={() => setFailed(user.avatar)} />
      ) : (
        initials
      )}
    </span>
  )
}