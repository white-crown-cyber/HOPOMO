// Images and videos with a reserved aspect ratio (no layout shift) and a local placeholder on failure.
import { useRef, useState } from 'react'
import { ImageOff, VideoOff } from 'lucide-react'
import { useAutoplayVideo } from '../hooks/useAutoplayVideo'

function Placeholder({ video, onRetry }: { video?: boolean; onRetry: () => void }) {
  const Icon = video ? VideoOff : ImageOff
  return (
    <span className="media-failed">
      <Icon size={28} aria-hidden="true" />
      <span>{video ? 'Video' : 'Image'} could not load</span>
      <span className="link" role="button" tabIndex={0}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); onRetry() }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onRetry() } }}>Retry</span>
    </span>
  )
}

export function Picture({ src, alt, ratio = '4 / 3' }: { src?: string; alt: string; ratio?: string }) {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)
  return (
    <span className={`media ${state}`} style={{ aspectRatio: ratio }}>
      {!src || state === 'failed'
        ? <Placeholder onRetry={() => { setState('loading'); setAttempt(attempt + 1) }} />
        : <img key={attempt} src={src} alt={alt} loading="lazy" onLoad={() => setState('ready')} onError={() => setState('failed')} />}
    </span>
  )
}

// autoplay: feed videos start muted when mostly on screen and pause when they leave (see useAutoplayVideo).
export function Video({ src, poster, label, autoplay = false }: { src?: string; poster?: string; label: string; autoplay?: boolean }) {
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const video = useRef<HTMLVideoElement>(null)
  useAutoplayVideo(video, autoplay && !!src && !failed)
  return (
    <span className={`media ready video ${failed ? 'failed' : ''}`} style={{ aspectRatio: '4 / 5' }}>
      {!src || failed
        ? <Placeholder video onRetry={() => { setFailed(false); setAttempt(attempt + 1) }} />
        : <video key={attempt} ref={video} src={src} poster={poster} controls muted={autoplay} loop={autoplay} playsInline preload={autoplay ? 'metadata' : 'none'} aria-label={label} onError={() => setFailed(true)} />}
    </span>
  )
}