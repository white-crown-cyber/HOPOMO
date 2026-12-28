import { useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react'
import { useAuth } from '../store/authStore'
import { useStories } from '../store/storyStore'
import type { User } from '../types/models'
import './avatar.css'

interface Props {
  user: User
  size?: number
  ring?: boolean // marks people you are Bonded with
  className?: string
  story?: 'open' | 'ring' | 'off' // tapping opens the story, only the ring is shown, or neither
}

// Falls back to initials when there is no picture or it fails to load.
export default function Avatar({ user, size = 40, ring = false, className, story = 'open' }: Props) {
  const [failed, setFailed] = useState<string>()
  const group = useStories((s) => (story === 'off' || size < 28 ? undefined : s.groups.find((g) => g.person.id === user.id)))
  const open = useStories((s) => s.open)
  const mine = useAuth((s) => s.user?.id === user.id)
  const initials = user.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()

  const picture = (
    <span
      className={`avatar${ring && !group ? ' ring' : ''}${className ? ' ' + className : ''}`}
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
  if (!group) return picture

  const fresh = mine || group.items.some((i) => !i.seen) // my own keeps its wave while it is up
  // The picture often sits inside a link: opening the story must not follow it.
  const show = (event: MouseEvent | KeyboardEvent) => { event.preventDefault(); event.stopPropagation(); open(user.id) }
  const button = story === 'open'
    ? { role: 'button', tabIndex: 0, 'aria-label': `View story by ${user.name}`, onClick: show, onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') show(e) } }
    : {}

  return (
    <span className={fresh ? 'story-ring' : 'story-ring seen'} style={{ '--s': `${size}px` } as CSSProperties} {...button}>
      <i className="story-wave" aria-hidden="true" />
      {picture}
    </span>
  )
}
