// The timeline. Tap the ruler to move the line. Tap a clip to select it, then drag it, or drag its ends to trim.
// Works with a finger and with a mouse.
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { end, longest, pack, SHORTEST, AUDIO_TRACK, STICKER_TRACK, TEXT_TRACK, VIDEO_TRACK } from '../../logic/clips'
import type { Clip, MediaAsset } from '../../types/editor.types'

const PX = 56 // one second
const ROWS = [VIDEO_TRACK, AUDIO_TRACK, TEXT_TRACK, STICKER_TRACK]

interface Props {
  clips: Clip[]
  assets: MediaAsset[]
  time: number
  selected: string | null
  onSeek: (time: number) => void
  onSelect: (id: string | null) => void
  onChange: (clips: Clip[]) => void
}

type Drag = { id: string; part: 'move' | 'left' | 'right'; x: number; clip: Clip }

export default function Timeline({ clips, assets, time, selected, onSeek, onSelect, onChange }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const [draft, setDraft] = useState<Clip[]>()
  const shown = draft ?? clips
  const total = Math.max(0, ...shown.map(end))

  // Follow the line while it moves.
  useEffect(() => {
    const el = scroller.current
    const x = time * PX
    if (el && (x < el.scrollLeft || x > el.scrollLeft + el.clientWidth - 48)) el.scrollLeft = x - 24
  }, [time])

  function start(event: PointerEvent, clip: Clip, part: Drag['part']) {
    if (clip.id !== selected) return // the first tap only selects, so swiping still scrolls
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: clip.id, part, x: event.clientX, clip }
  }

  function move(event: PointerEvent) {
    const d = drag.current
    if (!d) return
    const by = (event.clientX - d.x) / PX
    const c = d.clip
    const asset = assets.find((a) => a.id === c.assetId)
    let next: Clip
    if (d.part === 'right') next = { ...c, duration: Math.min(longest(c, asset), Math.max(SHORTEST, c.duration + by)) }
    else if (d.part === 'left') {
      const timed = asset && asset.kind !== 'image'
      const cut = Math.min(c.duration - SHORTEST, Math.max(timed ? -c.offset / c.speed : -600, by))
      next = { ...c, start: Math.max(0, c.start + cut), offset: timed ? c.offset + cut * c.speed : 0, duration: c.duration - cut }
    } else next = { ...c, start: Math.max(0, c.start + by) }
    setDraft(clips.map((x) => (x.id === d.id ? next : x)))
  }

  function drop() {
    const d = drag.current
    drag.current = null
    if (!d || !draft) return
    // A moved video clip takes the place its middle is over.
    const moved = d.part === 'move' && d.clip.trackId === VIDEO_TRACK
    const order = moved ? draft.map((c) => (c.id === d.id ? { ...c, start: c.start + (c.start > d.clip.start ? c.duration / 2 : -c.duration / 2) } : c)) : draft
    onChange(pack(order))
    setDraft(undefined)
  }

  const seek = (event: React.MouseEvent<HTMLDivElement>) => {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left
    onSeek(Math.min(total, Math.max(0, x / PX)))
  }

  return (
    <div className="studio-timeline" ref={scroller}>
      <div className="studio-strip" style={{ width: total * PX + 160 }}>
        <div className="studio-ruler" onClick={seek} role="slider" aria-label="Position" aria-valuemin={0} aria-valuemax={Math.round(total)} aria-valuenow={Math.round(time)} tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'ArrowLeft') onSeek(Math.max(0, time - 0.5)); if (e.key === 'ArrowRight') onSeek(Math.min(total, time + 0.5)) }}>
          {Array.from({ length: Math.ceil(total) + 3 }, (_, i) => <span key={i} style={{ left: i * PX }}>{i}s</span>)}
        </div>
        {ROWS.filter((row) => row === VIDEO_TRACK || shown.some((c) => c.trackId === row)).map((row) => (
          <div key={row} className="studio-row" onClick={(e) => { if (e.target === e.currentTarget) { onSelect(null); seek(e) } }}>
            {shown.filter((c) => c.trackId === row).map((clip) => {
              const asset = assets.find((a) => a.id === clip.assetId)
              const on = clip.id === selected
              return (
                <div key={clip.id} role="button" tabIndex={0} aria-pressed={on} aria-label={asset?.name ?? clip.text ?? 'Clip'}
                  className={`studio-clip ${row}${on ? ' on' : ''}`}
                  style={{ left: clip.start * PX, width: Math.max(12, clip.duration * PX - 2), backgroundImage: row === VIDEO_TRACK && asset?.thumbnail ? `url(${asset.thumbnail})` : undefined }}
                  onClick={() => onSelect(clip.id)} onKeyDown={(e) => { if (e.key === 'Enter') onSelect(clip.id) }}
                  onPointerDown={(e) => start(e, clip, 'move')} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}>
                  {row !== VIDEO_TRACK && <span>{clip.text ?? asset?.name}</span>}
                  {on && (['left', 'right'] as const).map((side) => (
                    <i key={side} className={`studio-handle ${side}`} onPointerDown={(e) => start(e, clip, side)} />
                  ))}
                </div>
              )
            })}
          </div>
        ))}
        <div className="studio-line" style={{ left: time * PX }} />
      </div>
    </div>
  )
}
