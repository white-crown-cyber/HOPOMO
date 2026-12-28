// Full-screen vertical videos. Same upper navigation as Home; Explore shows the most liked first.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { VideoOff, Volume2, VolumeX } from 'lucide-react'
import AppHeader from '../../app/layouts/AppHeader'
import Avatar from '../../shared/components/Avatar'
import { hashtagParts } from '../create/RichPostText'
import VerifiedBadge from '../../shared/components/VerifiedBadge'
import { EmptyState } from '../../shared/components/States'
import Tabs from '../../shared/components/Tabs'
import { feeds, useFeed } from '../../shared/hooks/useFeed'
import { PlayIcon } from '../../shared/icons/icons'
import { useApp, useCircle, useMe, useUsers } from '../../shared/store/appStore'
import { useRemoteAuthors, toUser } from '../../shared/store/remoteAuthors'
import { fetchPostsFeed } from '../../shared/services/postsApi'
import { absorbPosts } from '../../shared/services/sync'
import { useUiStore } from '../../shared/store/uiStore'
import type { Post } from '../../shared/types/models'
import CommentsSheet from '../posts/CommentsSheet'
import PostActions from '../posts/PostActions'
import RepostLabel from '../posts/RepostLabel'
import PostMenu from '../posts/PostMenu'
import FollowButton from '../profile/FollowButton'
import '../posts/posts.css'
import { useLivePosts } from '../../shared/store/postCache'
import './snips.css'
import { Loading } from '../../shared/components/Loader'

const clock = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds || 0))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export default function SnipsPage() {
  const [feed, setFeed] = useFeed()
  const [muted, setMuted] = useState(!useUiStore.getState().sound)
  const followed = useApp((s) => s.followed)
  const bonds = useCircle()
  const myId = useMe().id
  const [videos, setVideos] = useState<Post[]>([])
  const [cursor, setCursor] = useState<string>()
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  const fetching = useRef(false)
  const end = useRef<HTMLDivElement>(null)

  const load = useCallback(async (after?: string) => {
    if (fetching.current) return
    fetching.current = true
    if (!after) setStatus('loading')
    try {
      const r = await fetchPostsFeed({ destination: 'snips', limit: 10, cursor: after })
      const fresh = absorbPosts(r.posts)
      setVideos((old) => (after ? [...old, ...fresh] : fresh))
      setCursor(r.nextCursor)
      setStatus('ready')
    } catch {
      if (!after) setStatus('failed')
    } finally {
      fetching.current = false
    }
  }, [])

  useEffect(() => { void load() }, [load])

  // Ask for the next page when the end of the reel comes near.
  useEffect(() => {
    const el = end.current
    if (!el || !cursor) return
    const watcher = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) void load(cursor) }, { rootMargin: '100%' })
    watcher.observe(el)
    return () => watcher.disconnect()
  }, [cursor, load, feed, status])

  const live = useLivePosts(videos)
  const inBonds = new Set(bonds.map((u) => u.id))
  const shown =
    feed === 'Bonded' ? live.filter((p) => inBonds.has(p.authorId))
    : feed === 'Following' ? live.filter((p) => p.authorId === myId || followed.includes(p.authorId))
    : feed === 'Explore' ? [...live].sort((a, b) => b.likes - a.likes)
    : live

  return (
    <div className="snips">
      <h1 className="sr-only">Snips</h1>
      <AppHeader overlay />
      <div className="snips-tabs"><Tabs label="Snips feed" options={feeds} value={feed} onChange={setFeed} variant="pills" className="glass" /></div>
      {status === 'loading' ? (
        <Loading>Getting the latest Snips.</Loading>
      ) : status === 'failed' ? (
        <EmptyState title="Couldn't load Snips" action={<button className="button" onClick={() => void load()}>Retry</button>}>Check your connection and try again.</EmptyState>
      ) : shown.length === 0 ? (
        <EmptyState title={feed === 'Bonded' ? 'No one is Bonded with you yet' : 'No Snips here yet'} action={<Link className="button" to="/search">Find people</Link>}>
          Videos from people you are Bonded with appear here. You are Bonded when you follow each other.
        </EmptyState>
      ) : (
        <div className="reel" key={feed}>
          {shown.map((post) => <Snip key={post.id} post={post} muted={muted} onMute={() => setMuted(!muted)} />)}
          <div ref={end} />
        </div>
      )}
    </div>
  )
}

function Snip({ post, muted, onMute }: { post: Post; muted: boolean; onMute: () => void }) {
  const me = useMe()
  const known = useUsers().find((u) => u.id === post.authorId)
  const remote = useRemoteAuthors((s) => s.byId[post.authorId])
  const author = post.authorId === me.id ? me : known ?? remote ?? toUser({ id: post.authorId, username: 'unknown', displayName: 'Unknown', avatarUrl: null })
  const autoplay = useUiStore((s) => s.autoplay)
  const video = useRef<HTMLVideoElement>(null)
  const scrubbing = useRef(false)
  const userPaused = useRef(false) // only a tap by the person opens the timeline, never scrolling
  const [playing, setPlaying] = useState(false)
  const [controls, setControls] = useState(false) // paused by the person: show the centred play mark and a bigger timeline
  const [dragging, setDragging] = useState(false)
  const [everPlayed, setEverPlayed] = useState(false)
  const [time, setTime] = useState({ now: 0, total: 0 })
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [comments, setComments] = useState(false)
  const own = author.id === me.id
  const canAutoplay = autoplay && !window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // Play only the video that is on screen. With reduced motion or autoplay off, wait for a tap.
  useEffect(() => {
    const el = video.current
    if (!el) return
    const watcher = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio >= 0.6) { if (canAutoplay && !userPaused.current) void el.play().catch(() => {}) }
      else { userPaused.current = false; setControls(false); el.pause() } // scrolled away: reset, timeline stays closed
    }, { threshold: [0, 0.6] })
    watcher.observe(el)
    return () => watcher.disconnect()
  }, [attempt, state === 'failed', canAutoplay])

  // Pausing only stops the video: the caption, buttons and counts stay exactly where they are.
  const onPlay = () => { setPlaying(true); setEverPlayed(true); setControls(false) }
  const onPause = () => { setPlaying(false); if (userPaused.current) setControls(true) }

  const toggle = () => {
    const el = video.current!
    if (el.paused) { userPaused.current = false; void el.play().catch(() => {}) }
    else { userPaused.current = true; el.pause() }
  }
  const seek = (value: number) => {
    const el = video.current
    if (el?.duration) { el.currentTime = (value / 1000) * el.duration; setTime({ now: el.currentTime, total: el.duration }) }
  }
  const progress = time.total ? (time.now / time.total) * 1000 : 0

  return (
    <article className={`snip${controls ? ' show-controls' : ''}${dragging ? ' dragging' : ''}${!canAutoplay && !everPlayed ? ' idle' : ''}`} aria-label={`Video by ${author.name}`}>
      {state === 'failed' || !post.media ? (
        <div className="state"><VideoOff size={32} /><p>This video could not load.</p>
          <button className="button" onClick={() => { setState('loading'); setAttempt(attempt + 1) }}>Retry</button></div>
      ) : (
        <div className="snip-video">
          <video key={attempt} ref={video} src={post.media} poster={post.poster} muted={muted} loop playsInline preload="metadata"
            onClick={toggle} onPlay={onPlay} onPause={onPause}
            onTimeUpdate={(e) => setTime({ now: e.currentTarget.currentTime, total: e.currentTarget.duration || 0 })}
            onLoadedData={() => setState('ready')} onError={() => setState('failed')} />
          <button className="play-pause" aria-label={playing ? 'Pause video' : 'Play video'} tabIndex={controls || (!canAutoplay && !everPlayed) ? 0 : -1} onClick={toggle}>
            <PlayIcon size={56} />
          </button>
          <button className="mute" aria-label={muted ? 'Turn sound on' : 'Turn sound off'} onClick={onMute}>{muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>
          <span className="time" aria-hidden="true">{clock(time.now)} / {clock(time.total)}</span>
          <input className="scrub" type="range" min={0} max={1000} value={progress} aria-label="Seek" aria-valuetext={`${clock(time.now)} of ${clock(time.total)}`}
            onPointerDown={() => { scrubbing.current = true; setDragging(true) }}
            onPointerUp={() => { scrubbing.current = false; setDragging(false) }}
            onPointerCancel={() => { scrubbing.current = false; setDragging(false) }}
            onChange={(e) => seek(Number(e.target.value))} style={{ '--p': `${progress / 10}%` } as React.CSSProperties} />
        </div>
      )}
      <div className="snip-info">
        <RepostLabel post={post} />
        <Link to={own ? '/signature' : `/signature/${author.id}`}><strong>@{author.handle}{author.verified && <VerifiedBadge size={16} />}</strong></Link>
        {post.text && <p>{hashtagParts(post.text)}</p>}
      </div>
      <div className="snip-rail">
        <div className="rail-author">
          <Link to={own ? '/signature' : `/signature/${author.id}`} aria-label={`${author.name}'s signature`}><Avatar user={author} size={48} ring /></Link>
          {!own && <FollowButton userId={author.id} compact />}
        </div>
        <PostActions post={post} layout="stack" commentsOpen={comments} onComments={() => setComments(true)}>
          <PostMenu post={post} placement="left" vertical={false} className="rail-more" />
        </PostActions>
      </div>
      {comments && <CommentsSheet post={post} onClose={() => setComments(false)} />}
    </article>
  )
}
