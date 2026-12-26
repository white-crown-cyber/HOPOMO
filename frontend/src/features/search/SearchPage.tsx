// Search people and posts. Without a word it shows topics and the discovery grid.
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Avatar from '../../shared/components/Avatar'
import { SearchIcon } from '../../shared/icons/icons'
import { useApp, useUsers } from '../../shared/store/appStore'
import { ArrowLeft } from 'lucide-react'
import FollowButton from '../profile/FollowButton'
import ExploreGrid from './ExploreGrid'
import { searchPeople } from '../../shared/services/socialApi'
import { toUser, useRemoteAuthors } from '../../shared/store/remoteAuthors'
import './search.css'

export default function SearchPage() {
  const [params, setParams] = useSearchParams()
  const query = (params.get('q') ?? '').trim()
  const [text, setText] = useState(query)
  const users = useUsers()
  const trending = useApp((s) => s.data!.trending)
  const navigate = useNavigate()
  const [found, setFound] = useState<{ query: string; ids: string[]; failed?: boolean }>()
  useEffect(() => {
    if (!query) return
    let current = true // an older, slower answer must not replace a newer one
    searchPeople(query)
      .then((list) => {
        useRemoteAuthors.getState().setMany(list.map(toUser))
        if (current) setFound({ query, ids: list.map((p) => p.id) })
      })
      .catch(() => { if (current) setFound({ query, ids: [], failed: true }) })
    return () => { current = false }
  }, [query])
  const result = found?.query === query ? found : undefined
  const people = users.filter((u) => result?.ids.includes(u.id))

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
      {query && !result && <p className="muted">Searching…</p>}
      {result?.failed && <p className="muted">Couldn't search people. Check your connection and try again.</p>}
      {query && !query.startsWith('#') && result && !result.failed && people.length === 0 && <p className="muted">No people found.</p>}
      {people.length > 0 && (
        <ul className="list">
          {people.map((u) => (
            <li key={u.id} className="row person">
              <Avatar user={u} />
              <Link className="grow" to={`/signature/${u.id}`}><strong>{u.name}</strong> <span className="muted">@{u.handle}</span></Link>
              <FollowButton userId={u.id} />
            </li>
          ))}
        </ul>
      )}
      <ExploreGrid query={query} />
    </div>
  )
}