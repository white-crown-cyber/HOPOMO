// Full-screen stories. Tap the right side for the next one, the left side to go back.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye, Flag, Trash2, X } from 'lucide-react'
import Avatar from '../../shared/components/Avatar'
import ReportModal from '../safety/ReportModal'
import { toast } from '../../shared/components/toast'
import { useOverlayLock } from '../../shared/hooks/useOverlayLock'
import { markStorySeen, removeStory, type StoryGroup } from '../../shared/services/storiesApi'
import { toUser } from '../../shared/store/remoteAuthors'
import { timeAgo } from '../../shared/utils/format'

const PHOTO_MS = 5000

export default function StoryViewer({ groups, start, myId, onClose }: { groups: StoryGroup[]; start: number; myId: string; onClose: () => void }) {
  const [at, setAt] = useState(() => ({ group: start, item: Math.max(0, groups[start].items.findIndex((i) => !i.seen)) }))
  const [done, setDone] = useState(0) // 0 to 1 of the one on screen
  const [paused, setPaused] = useState(false)
  const [showViewers, setShowViewers] = useState(false)
  const [reporting, setReporting] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const pressedAt = useRef(0)
  useOverlayLock()

  const group = groups[at.group]
  const story = group.items[at.item]
  const mine = group.person.id === myId
  const held = paused || showViewers || reporting

  useEffect(() => {
    const d = dialog.current
    if (d && !d.open) d.showModal()
    return () => d?.close()
  }, [])

  function go(step: 1 | -1) {
    setDone(0)
    setShowViewers(false)
    const item = at.item + step
    if (item >= 0 && item < group.items.length) return setAt({ group: at.group, item })
    const next = at.group + step
    if (next < 0) return
    if (next >= groups.length) return onClose()
    setAt({ group: next, item: step === 1 ? 0 : groups[next].items.length - 1 })
  }

  useEffect(() => {
    story.seen = true
    if (!mine) void markStorySeen(story.id).catch(() => {})
  }, [story, mine])

  // Photos move on by themselves; videos report their own progress.
  useEffect(() => {
    if (story.kind !== 'photo' || held) return
    const timer = setInterval(() => setDone((d) => d + 100 / PHOTO_MS), 100)
    return () => clearInterval(timer)
  }, [story, held])
  useEffect(() => { if (done >= 1) go(1) }, [done])
  useEffect(() => {
    if (held) video.current?.pause()
    else void video.current?.play().catch(() => {
      // Phones may refuse to start sound by itself: play it silently instead.
      if (!video.current) return
      video.current.muted = true
      void video.current.play().catch(() => {})
    })
  }, [held, story])

  async function remove() {
    try {
      await removeStory(story.id)
      toast('Story deleted')
      onClose()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not delete the story.')
    }
  }

  return (
    <>
    <dialog ref={dialog} className="story-viewer" aria-label={`Story by ${group.person.displayName}`} onCancel={(e) => { e.preventDefault(); onClose() }}>
      <div className="story-frame">
        {story.kind === 'video' ? (
          <video key={story.id} ref={video} src={story.mediaUrl} poster={story.posterUrl} autoPlay playsInline
            onTimeUpdate={(e) => setDone(e.currentTarget.currentTime / (e.currentTarget.duration || 1))} onEnded={() => go(1)} />
        ) : <img key={story.id} src={story.mediaUrl} alt={`Story by ${group.person.displayName}`} />}

        <button className="story-tap back" aria-label="Previous story" onClick={() => go(-1)} />
        <button className="story-tap next" aria-label="Next story" onClick={(e) => { if (e.detail === 0 || Date.now() - pressedAt.current < 350) go(1) }} // holding only pauses
          onPointerDown={() => { pressedAt.current = Date.now(); setPaused(true) }} onPointerUp={() => setPaused(false)} onPointerCancel={() => setPaused(false)} />

        <header>
          <div className="story-bars">{group.items.map((i, n) => <i key={i.id}><b style={{ width: `${n < at.item ? 100 : n > at.item ? 0 : Math.min(1, done) * 100}%` }} /></i>)}</div>
          <div className="row">
            <Link className="row grow" to={mine ? '/signature' : `/signature/${group.person.id}`}>
              <Avatar user={toUser(group.person)} size={32} story="off" />
              <span><strong>{mine ? 'Your story' : group.person.displayName}</strong> <small>{timeAgo(story.createdAt)}</small></span>
            </Link>
            {!mine && <button className="icon-button" aria-label="Report this story" onClick={() => setReporting(true)}><Flag size={20} /></button>}
            <button className="icon-button" aria-label="Close" onClick={onClose}><X size={22} /></button>
          </div>
        </header>

        {mine && (
          <footer>
            {showViewers && (
              <ul className="story-viewers">
                {story.viewers?.length ? story.viewers.map((v) => <li key={v.id} className="row"><Avatar user={toUser(v)} size={28} story="off" /><Link to={`/signature/${v.id}`}>{v.displayName}</Link></li>) : <li>No one has seen it yet.</li>}
              </ul>
            )}
            <div className="row">
              <button className="story-action grow" onClick={() => setShowViewers(!showViewers)}><Eye size={18} />{story.viewers?.length ?? 0} {story.viewers?.length === 1 ? 'view' : 'views'}</button>
              <button className="story-action" onClick={() => void remove()}><Trash2 size={18} />Delete</button>
            </div>
          </footer>
        )}
      </div>
    </dialog>
    {reporting && <ReportModal type="story" targetId={story.id} onClose={() => setReporting(false)} />}
    </>
  )
}
