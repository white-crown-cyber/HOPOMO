// Shows what is under the line on the timeline, and plays it.
import { useEffect, useRef } from 'react'
import { end, FILTERS, STICKER_TRACK, TEXT_TRACK, VIDEO_TRACK, AUDIO_TRACK } from '../../logic/clips'
import type { Clip, MediaAsset } from '../../types/editor.types'

interface Props { clips: Clip[]; assets: MediaAsset[]; time: number; playing: boolean }

export default function Preview({ clips, assets, time, playing }: Props) {
  const total = Math.max(0, ...clips.map(end))
  const at = Math.min(time, Math.max(0, total - 0.01))
  const on = (track: string) => clips.find((c) => c.trackId === track && c.start <= at && at < end(c))
  const picture = on(VIDEO_TRACK)
  const sound = on(AUDIO_TRACK)
  const asset = assets.find((a) => a.id === picture?.assetId)
  const audio = assets.find((a) => a.id === sound?.assetId)
  const look = picture && { opacity: picture.opacity, filter: FILTERS[picture.filter], transform: `scale(${picture.scale})` }

  return (
    <div className="studio-frame">
      {asset?.kind === 'video' && picture && <Player key={asset.id} kind="video" src={asset.url} clip={picture} time={at} playing={playing} style={look} />}
      {asset?.kind === 'image' && <img src={asset.url} alt="" style={look} />}
      {audio && sound && <Player key={audio.id} kind="audio" src={audio.url} clip={sound} time={at} playing={playing} />}
      {[on(STICKER_TRACK), on(TEXT_TRACK)].map((c) => c && (
        <span key={c.id} className={c.trackId === TEXT_TRACK ? 'studio-words' : 'studio-sticker'} style={{ opacity: c.opacity, scale: String(c.scale) }}>{c.text}</span>
      ))}
    </div>
  )
}

function Player({ kind, src, clip, time, playing, style }: { kind: 'video' | 'audio'; src: string; clip: Clip; time: number; playing: boolean; style?: React.CSSProperties }) {
  const media = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const el = media.current
    if (!el) return
    const wanted = clip.offset + (time - clip.start) * clip.speed
    el.playbackRate = clip.speed
    if (!playing || Math.abs(el.currentTime - wanted) > 0.3) el.currentTime = wanted
    if (playing && el.paused) void el.play().catch(() => {})
    if (!playing) el.pause()
  }, [clip, time, playing])
  return kind === 'video'
    ? <video ref={media} src={src} playsInline preload="auto" style={style} />
    : <audio ref={media} src={src} preload="auto" />
}
