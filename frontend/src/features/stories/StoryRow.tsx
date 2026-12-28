// The row on Home: your story, then other people's, then the rest of the people you are Bonded with.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import Avatar from '../../shared/components/Avatar'
import { useStories } from '../../shared/store/storyStore'
import { useCircle, useMe } from '../../shared/store/appStore'
import { useAuth } from '../../shared/store/authStore'
import { toUser } from '../../shared/store/remoteAuthors'
import type { User } from '../../shared/types/models'
import AddStory from './AddStory'
import './stories.css'

export default function StoryRow() {
  const me = useMe()
  const circle = useCircle()
  const signedIn = useAuth((s) => !!s.user)
  const { groups, refresh: load, open } = useStories()
  const [file, setFile] = useState<File>()
  const picker = useRef<HTMLInputElement>(null)

  useEffect(() => { if (signedIn) void load() }, [signedIn, load])

  if (!signedIn) return null
  const own = groups.findIndex((g) => g.person.id === me.id)
  const others = groups.filter((g) => g.person.id !== me.id)
  const quiet = circle.filter((u) => !groups.some((g) => g.person.id === u.id))
  const first = (name: string) => name.split(' ')[0]

  const face = (user: User) => <span className="story-face"><Avatar user={user} size={60} story="ring" /></span>

  return (
    <>
      <ul className="story-row" aria-label="Stories">
        <li className="mine">
          <button type="button" onClick={() => (own >= 0 ? open(me.id) : picker.current?.click())} aria-label={own >= 0 ? 'View your story' : 'Add a story'}>
            {face(me)}<span className="story-name">Your story</span>
          </button>
          <button type="button" className="story-add" aria-label="Add to your story" onClick={() => picker.current?.click()}><Plus size={14} /></button>
        </li>
        {others.map((g) => (
          <li key={g.person.id}>
            <button type="button" onClick={() => open(g.person.id)} aria-label={`View story by ${g.person.displayName}`}>
              {face(toUser(g.person))}<span className="story-name">{first(g.person.displayName)}</span>
            </button>
          </li>
        ))}
        {quiet.map((u) => <li key={u.id}><Link to={`/signature/${u.id}`}>{face(u)}<span className="story-name">{first(u.name)}</span></Link></li>)}
      </ul>
      <input ref={picker} type="file" accept="image/*,video/*" hidden onChange={(e) => { setFile(e.target.files?.[0]); e.target.value = '' }} />
      {file && <AddStory file={file} onClose={() => setFile(undefined)} onDone={() => { setFile(undefined); void load() }} />}
    </>
  )
}
