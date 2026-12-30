import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { ImageOff, Maximize2, Play, VideoOff, Volume2, VolumeX } from 'lucide-react'
import { useAutoplayVideo } from '../hooks/useAutoplayVideo'

function Placeholder({ video, onRetry }: { video?: boolean; onRetry: () => void }) {
  const Icon = video ? VideoOff : ImageOff
  return (
    <span className="media-failed">
      <Icon size={28} aria-hidden="true" />
      <span>{video ? 'Video' : 'Image'} could not load</span>
      <span className="link" role="button" tabIndex={0}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); onRetry() }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); onRetry() } }}>Retry</span>
    </span>
  )
}

export function Picture({ src, alt, ratio }: { src?: string; alt: string; ratio?: string }) {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [own, setOwn] = useState<string>() // the photo's own shape, used unless a tile asks for one
  return (
    <span className={`media ${state}`} style={{ aspectRatio: ratio ?? own ?? '4 / 3' }}>
      {!src || state === 'failed'
        ? <Placeholder onRetry={() => { setState('loading'); setAttempt(attempt + 1) }} />
        : <img key={attempt} src={src} alt={alt} loading="lazy" onLoad={(e) => { setOwn(`${e.currentTarget.naturalWidth} / ${e.currentTarget.naturalHeight}`); setState('ready') }} onError={() => setState('failed')} />}
    </span>
  )
}

// The feed player: tap to play or pause, a sound button, full screen and a thin line to seek.
function Controls({ video }: { video: RefObject<HTMLVideoElement | null> }) {
  const [state, setState] = useState({ paused: true, muted: true, at: 0, length: 0 })
  useEffect(() => {
    const el = video.current
    if (!el) return
    const read = () => setState({ paused: el.paused, muted: el.muted, at: el.currentTime, length: el.duration || 0 })
    const events = ['play', 'pause', 'volumechange', 'timeupdate', 'loadedmetadata']
    events.forEach((name) => el.addEventListener(name, read))
    read()
    return () => events.forEach((name) => el.removeEventListener(name, read))
  }, [video])
  const toggle = () => { const el = video.current; if (el) { if (el.paused) void el.play().catch(() => {}); else el.pause() } }
  const full = () => {
    const el = video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null
    if (el?.requestFullscreen) void el.requestFullscreen().catch(() => {})
    else el?.webkitEnterFullscreen?.()
  }
  const left = Math.max(0, Math.round(state.length - state.at))
  return (
    <span className="player">
      <button type="button" className="player-tap" aria-label={state.paused ? 'Play' : 'Pause'} onClick={toggle}>
        {state.paused && <span className="player-big"><Play size={26} fill="currentColor" /></span>}
      </button>
      <span className="player-time">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
      <span className="player-side">
        <button type="button" aria-label="Full screen" onClick={full}><Maximize2 size={16} /></button>
        <button type="button" aria-label={state.muted ? 'Turn sound on' : 'Turn sound off'} onClick={() => { if (video.current) video.current.muted = !video.current.muted }}>{state.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
      </span>
      <input type="range" className="player-line" aria-label="Seek" min={0} max={state.length || 1} step="any" value={state.at}
        style={{ '--done': `${state.length ? (state.at / state.length) * 100 : 0}%` } as CSSProperties}
        onChange={(e) => { if (video.current) video.current.currentTime = Number(e.target.value) }} />
    </span>
  )
}

// autoplay: feed videos start muted when mostly on screen and pause when they leave (see useAutoplayVideo).
export function Video({ src, poster, label, autoplay = false, onWatch }: { src?: string; poster?: string; label: string; autoplay?: boolean; onWatch?: () => void }) {
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [ratio, setRatio] = useState<string>('4 / 5')
  const video = useRef<HTMLVideoElement>(null)
  useAutoplayVideo(video, autoplay && !!src && !failed)
  return (
    <span className={`media ready video ${failed ? 'failed' : ''}`} style={{ aspectRatio: ratio }}>
      {!src || failed
        ? <Placeholder video onRetry={() => { setFailed(false); setAttempt(attempt + 1) }} />
        : <video key={attempt} ref={video} src={src} poster={poster} controls={!autoplay} muted={autoplay} loop={autoplay} playsInline preload={autoplay ? 'metadata' : 'none'} aria-label={label} onError={() => setFailed(true)} onTimeUpdate={(e) => { if (e.currentTarget.currentTime >= 2) onWatch?.() }} onEnded={() => onWatch?.()} onLoadedMetadata={(e) => {
            const v = e.currentTarget
            if (v.videoWidth && v.videoHeight) setRatio(`${v.videoWidth} / ${v.videoHeight}`)
          }} />}
      {autoplay && !!src && !failed && <Controls video={video} key={`c${attempt}`} />}
    </span>
  )
}