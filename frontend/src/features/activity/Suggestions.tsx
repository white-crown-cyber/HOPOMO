// For people who follow fewer than ten: a minute after opening, a few accounts to follow. At most once a day.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Avatar from '../../shared/components/Avatar'
import BottomSheet from '../../shared/components/BottomSheet'
import FollowButton from '../profile/FollowButton'
import type { ApiPerson } from '../../shared/services/socialApi'
import { useApp } from '../../shared/store/appStore'
import { toPerson, useRemoteAuthors } from '../../shared/store/remoteAuthors'
import type { User } from '../../shared/types/models'
import './activity.css'

const KEY = 'hopomo-suggested'

export default function Suggestions() {
  const [people, setPeople] = useState<User[]>([])

  useEffect(() => {
    const today = new Date().toDateString()
    try { if (localStorage.getItem(KEY) === today) return } catch { /* shown again next visit */ }
    const timer = window.setTimeout(() => {
      const { data, followed } = useApp.getState()
      // Not on top of something else that is open.
      if (!data || followed.length >= 10 || document.querySelector('dialog[open], [role="dialog"]')) return
      void fetch('/api/social/suggestions', { credentials: 'include' })
        .then((r) => r.json() as Promise<{ people?: ApiPerson[] }>)
        .then(({ people: found = [] }) => {
          if (!found.length) return
          const list = found.map(toPerson)
          useRemoteAuthors.getState().setMany(list)
          setPeople(list)
          try { localStorage.setItem(KEY, today) } catch { /* not remembered */ }
        })
        .catch(() => {})
    }, 60_000)
    return () => window.clearTimeout(timer)
  }, [])

  if (!people.length) return null
  const close = () => setPeople([])
  return (
    <BottomSheet title="People to follow" onClose={close}>
      <ul className="suggested">
        {people.map((u) => (
          <li key={u.id} className="row">
            <Link to={`/signature/${u.id}`} onClick={close}><Avatar user={u} size={44} story="off" /></Link>
            <Link to={`/signature/${u.id}`} onClick={close} className="grow"><strong>{u.name}</strong><span className="muted">@{u.handle}</span></Link>
            <FollowButton userId={u.id} chip />
          </li>
        ))}
      </ul>
    </BottomSheet>
  )
}
