// Desktop and tablet search bar. On phones, the search icon in each header opens the Search screen.
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { SearchIcon } from '../../shared/icons/icons'

export default function TopBar() {
  const [query, setQuery] = useState('')
  const navigate = useNavigate()

  function submit(event: FormEvent) {
    event.preventDefault()
    navigate(`/search?q=${encodeURIComponent(query.trim())}`)
  }

  return (
    <header className="topbar">
      <form role="search" onSubmit={submit}>
        <button type="button" className="search-button" aria-label="Search"><SearchIcon size={20} /></button>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search Hopomo"
          aria-label="Search Hopomo"
          autoComplete="off"
        />
      </form>
    </header>
  )
}