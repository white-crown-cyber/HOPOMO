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

// autoplay: feed videos start muted when mostly on screen and pause when they leave (see useAutoplayVideo).
export function Video({ src, poster, label, autoplay = false }: { src?: string; poster?: string; label: string; autoplay?: boolean }) {
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [ratio, setRatio] = useState<string>('4 / 5')
  const video = useRef<HTMLVideoElement>(null)
  useAutoplayVideo(video, autoplay && !!src && !failed)
  return (
    <span className={`media ready video ${failed ? 'failed' : ''}`} style={{ aspectRatio: ratio }}>
      {!src || failed
        ? <Placeholder video onRetry={() => { setFailed(false); setAttempt(attempt + 1) }} />
        : <video key={attempt} ref={video} src={src} poster={poster} controls muted={autoplay} loop={autoplay} playsInline preload={autoplay ? 'metadata' : 'none'} aria-label={label} onError={() => setFailed(true)} onLoadedMetadata={(e) => {
            const v = e.currentTarget
            if (v.videoWidth && v.videoHeight) setRatio(`${v.videoWidth} / ${v.videoHeight}`)
          }} />}
    </span>
  )
}