// The row on Home: your story, then other people's, then the rest of the people you are Bonded with.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import Avatar from '../../shared/components/Avatar'
import { fetchStories, type StoryGroup } from '../../shared/services/storiesApi'
import { useCircle, useMe } from '../../shared/store/appStore'
import { useAuth } from '../../shared/store/authStore'
import { toUser } from '../../shared/store/remoteAuthors'
import type { User } from '../../shared/types/models'
import AddStory from './AddStory'
import StoryViewer from './StoryViewer'
import './stories.css'

export default function StoryRow() {
  const me = useMe()
  const circle = useCircle()
  const signedIn = useAuth((s) => !!s.user)
  const [groups, setGroups] = useState<StoryGroup[]>([])
  const [viewing, setViewing] = useState<number>()
  const [file, setFile] = useState<File>()
  const picker = useRef<HTMLInputElement>(null)

  const load = useCallback(() => {
    if (signedIn) fetchStories().then(setGroups).catch(() => {}) // the rest of Home still works
  }, [signedIn])
  useEffect(load, [load])

  if (!signedIn) return null
  const own = groups.findIndex((g) => g.person.id === me.id)
  const others = groups.filter((g) => g.person.id !== me.id)
  const quiet = circle.filter((u) => !groups.some((g) => g.person.id === u.id))
  const first = (name: string) => name.split(' ')[0]

  const face = (user: User, ring: 'new' | 'seen' | 'none') => <span className={`story-face ${ring}`}><Avatar user={user} size={60} /></span>

  return (
    <>
      <ul className="story-row" aria-label="Stories">
        <li className="mine">
          <button type="button" onClick={() => (own >= 0 ? setViewing(own) : picker.current?.click())} aria-label={own >= 0 ? 'View your story' : 'Add a story'}>
            {face(me, own >= 0 ? 'new' : 'none')}<span>Your story</span>
          </button>
          <button type="button" className="story-add" aria-label="Add to your story" onClick={() => picker.current?.click()}><Plus size={14} /></button>
        </li>
        {others.map((g) => (
          <li key={g.person.id}>
            <button type="button" onClick={() => setViewing(groups.indexOf(g))} aria-label={`View story by ${g.person.displayName}`}>
              {face(toUser(g.person), g.items.some((i) => !i.seen) ? 'new' : 'seen')}<span>{first(g.person.displayName)}</span>
            </button>
          </li>
        ))}
        {quiet.map((u) => <li key={u.id}><Link to={`/signature/${u.id}`}>{face(u, 'none')}<span>{first(u.name)}</span></Link></li>)}
      </ul>
      <input ref={picker} type="file" accept="image/*,video/*" hidden onChange={(e) => { setFile(e.target.files?.[0]); e.target.value = '' }} />
      {file && <AddStory file={file} onClose={() => setFile(undefined)} onDone={() => { setFile(undefined); load() }} />}
      {viewing !== undefined && <StoryViewer groups={groups} start={viewing} myId={me.id} onClose={() => { setViewing(undefined); load() }} />}
    </>
  )
}
