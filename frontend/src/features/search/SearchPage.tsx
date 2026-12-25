// Search people and posts. Without a word it shows topics and the discovery grid.
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Avatar from '../../shared/components/Avatar'
import { SearchIcon } from '../../shared/icons/icons'
import { useApp, useUsers } from '../../shared/store/appStore'
import { ArrowLeft } from 'lucide-react'
import FollowButton from '../profile/FollowButton'
import ExploreGrid from './ExploreGrid'
import './search.css'

export default function SearchPage() {
  const [params, setParams] = useSearchParams()
  const query = (params.get('q') ?? '').trim()
  const [text, setText] = useState(query)
  const users = useUsers()
  const trending = useApp((s) => s.data!.trending)
  const navigate = useNavigate()
  const people = query ? users.filter((u) => u.id !== users[0].id && [u.name, u.handle].some((v) => v.toLowerCase().includes(query.toLowerCase()))) : []

  const submit = (event: FormEvent) => { event.preventDefault(); setParams(text.trim() ? { q: text.trim() } : {}, { replace: true }) }

  return (
    <div className="page search-page">
      <form className="search-box" role="search" onSubmit={submit}>
        <button type="button" className="icon-button" aria-label="Back" onClick={() => navigate(-1)}><ArrowLeft size={22} /></button>
        <input className="input" type="search" autoFocus={!query} value={text} onChange={(e) => setText(e.target.value)} placeholder="Search people and posts" aria-label="Search people and posts" />
        <button className="icon-button" aria-label="Search"><SearchIcon size={24} /></button>
      </form>
      {!query && (
        <div className="topics">
          {trending.map((t) => <Link key={t} to={`/search?q=${t}`}>#{t}</Link>)}
        </div>
      )}
      <h1 className="sr-only">{query ? `Results for ${query}` : 'Search'}</h1>
      {people.length > 0 && (
        <ul className="list">
          {people.map((u) => (
            <li key={u.id} className="row person">
              <Avatar user={u} />
              <Link className="grow" to={`/profile/${u.id}`}><strong>{u.name}</strong> <span className="muted">@{u.handle}</span></Link>
              <FollowButton userId={u.id} />
            </li>
          ))}
        </ul>
      )}
      <ExploreGrid query={query} />
    </div>
  )
}