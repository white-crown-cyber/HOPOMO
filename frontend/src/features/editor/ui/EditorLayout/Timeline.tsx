// The timeline. The line stays in the middle and the clips slide under it: swipe to move through the video.
// Pinch or use the buttons to zoom. Tap a clip to select it, drag its ends to trim, hold it to move it.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { Plus, ZoomIn, ZoomOut } from 'lucide-react'
import { end, longest, look, pack, SHORTEST, AUDIO_TRACK, STICKER_TRACK, TEXT_TRACK, VIDEO_TRACK } from '../../logic/clips'
import type { Clip, MediaAsset } from '../../types/editor.types'
import { useFrames, type Strip } from './useFrames'

const ROWS = [VIDEO_TRACK, AUDIO_TRACK, TEXT_TRACK, STICKER_TRACK]
const TILE = 40 // width of one small picture
const HOLD_MS = 350
const zoomed = (px: number) => Math.max(16, Math.min(200, px))

interface Props {
  clips: Clip[]
  assets: MediaAsset[]
  time: number
  selected: string | null
  onSeek: (time: number) => void
  onSelect: (id: string | null) => void
  onChange: (clips: Clip[]) => void
  onAdd: () => void
  /** The small square between two video clips: choose how the second one comes in. */
  onJoin: (clip: Clip) => void
}

type Drag = { id: string; part: 'move' | 'left' | 'right'; x: number; left: number; at: number; clip: Clip }

function Filmstrip({ clip, px, strip }: { clip: Clip; px: number; strip?: Strip }) {
  if (!strip?.frames.length) return null
  const count = Math.min(200, Math.ceil((clip.duration * px) / TILE))
  return (
    <span className="studio-film" aria-hidden="true" style={{ filter: look(clip) }}>
      {Array.from({ length: count }, (_, i) => {
        // The moment in the middle of this small picture.
        const at = clip.offset + (((i + 0.5) * TILE) / px) * clip.speed
        const frame = strip.step ? Math.min(strip.frames.length - 1, Math.round(at / strip.step)) : 0
        return <img key={i} src={strip.frames[frame]} alt="" draggable={false} style={clip.flip ? { transform: 'scaleX(-1)' } : undefined} />
      })}
    </span>
  )
}

function Wave({ clip, px, waves }: { clip: Clip; px: number; waves?: number[] }) {
  if (!waves) return null
  const count = Math.min(1000, Math.floor((clip.duration * px) / 4))
  const path = Array.from({ length: count }, (_, i) => {
    const level = waves[Math.floor((clip.offset + ((i * 4) / px) * clip.speed) * 10)] ?? 0
    const height = Math.max(1, level * 24)
    return `M${i * 4 + 1} ${(30 - height) / 2}v${height}`
  }).join('')
  return <svg className="studio-wave" width={count * 4} height="30" aria-hidden="true"><path d={path} stroke="currentColor" strokeWidth="2" /></svg>
}

export default function Timeline({ clips, assets, time, selected, onSeek, onSelect, onChange, onAdd, onJoin }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const strips = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const hold = useRef<{ timer: number; x: number; y: number }>()
  const pinch = useRef<{ gap: number; px: number }>()
  const mouse = useRef<{ x: number; left: number; moved: boolean }>()
  const set = useRef(0) // where the code itself last scrolled to
  const [px, setPx] = useState(56) // one second
  const [draft, setDraft] = useState<Clip[]>()
  const [held, setHeld] = useState<string>()
  const strip = useFrames(assets)
  const shown = draft ?? clips
  const total = Math.max(0, ...shown.map(end))
  const pictures = shown.filter((c) => c.trackId === VIDEO_TRACK).sort((a, b) => a.start - b.start)

  // Keep the moment under the middle line.
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el || drag.current || Math.abs(el.scrollLeft - time * px) < 1) return
    el.scrollLeft = time * px
    set.current = el.scrollLeft
  }, [time, px, total])

  // A finger swiped the strip: the video goes there.
  function scrolled() {
    const left = scroller.current!.scrollLeft
    if (drag.current || Math.abs(left - set.current) < 2) return
    set.current = left
    onSeek(Math.max(0, Math.min(total, left / px)))
  }

  // Two fingers zoom; a held clip must not scroll the strip. These need listeners that may stop the browser.
  const zoom = useRef(px)
  zoom.current = px
  useEffect(() => {
    const el = scroller.current!
    const gap = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY)
    const start = (e: TouchEvent) => { if (e.touches.length === 2) { release(); pinch.current = { gap: gap(e), px: zoom.current } } }
    const move = (e: TouchEvent) => {
      if (drag.current) e.preventDefault()
      else if (pinch.current && e.touches.length === 2) { e.preventDefault(); setPx(zoomed((pinch.current.px * gap(e)) / pinch.current.gap)) }
    }
    const stop = (e: TouchEvent) => { if (e.touches.length < 2) pinch.current = undefined }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', stop)
    el.addEventListener('touchcancel', stop)
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', stop); el.removeEventListener('touchcancel', stop) }
  }, [])

  function release() {
    window.clearTimeout(hold.current?.timer)
    hold.current = undefined
  }
  useEffect(() => release, [])

  // The held clip follows the finger, also while the strip scrolls under it.
  function follow() {
    const d = drag.current
    if (!d) return
    const by = (d.at - d.x + scroller.current!.scrollLeft - d.left) / px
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

  // Near the side of the screen a held clip scrolls the strip, to reach clips that are out of sight.
  const creep = useRef(0)
  const latest = useRef(follow)
  latest.current = follow
  function edge() {
    const d = drag.current
    const el = scroller.current
    if (!d || !el) return
    const box = el.getBoundingClientRect()
    const by = d.at < box.left + 44 ? -7 : d.at > box.right - 44 ? 7 : 0
    if (by && Math.abs(d.at - d.x) > 20) {
      el.scrollLeft += by
      latest.current()
    }
    creep.current = requestAnimationFrame(edge)
  }
  useEffect(() => () => cancelAnimationFrame(creep.current), [])

  function start(event: PointerEvent, clip: Clip, part: Drag['part']) {
    const target = event.currentTarget
    const { pointerId, clientX: x, clientY: y, pointerType } = event
    const begin = () => {
      drag.current = { id: clip.id, part, x, left: scroller.current!.scrollLeft, at: x, clip }
      if (part === 'move') creep.current = requestAnimationFrame(edge)
      try { target.setPointerCapture(pointerId) } catch { /* the finger already left */ }
      if (part === 'move') { setHeld(clip.id); onSelect(clip.id); navigator.vibrate?.(15) }
    }
    event.stopPropagation()
    // The ends and the mouse drag at once; a finger holds first, so that swiping still scrolls.
    if (part !== 'move' || (pointerType === 'mouse' && clip.id === selected)) return begin()
    release()
    hold.current = { timer: window.setTimeout(begin, HOLD_MS), x, y }
  }

  function move(event: PointerEvent) {
    if (hold.current && Math.hypot(event.clientX - hold.current.x, event.clientY - hold.current.y) > 8) release()
    if (!drag.current) return
    drag.current.at = event.clientX
    follow()
  }

  function drop(event: PointerEvent) {
    release()
    cancelAnimationFrame(creep.current)
    setHeld(undefined)
    const d = drag.current
    drag.current = null
    if (!d || !draft) return
    // A moved video clip goes where the finger let go: after every clip whose middle is to its left.
    let order = draft
    if (d.part === 'move' && d.clip.trackId === VIDEO_TRACK) {
      const at = (event.clientX - strips.current!.getBoundingClientRect().left) / px
      const others = clips.filter((c) => c.trackId === VIDEO_TRACK && c.id !== d.id).sort((a, b) => a.start - b.start)
      const index = others.filter((c) => c.start + c.duration / 2 < at).length
      const sorted = [...others.slice(0, index), d.clip, ...others.slice(index)]
      order = clips.map((c) => { const i = sorted.findIndex((x) => x.id === c.id); return i < 0 ? c : { ...c, start: i } })
    }
    onChange(pack(order))
    setDraft(undefined)
  }

  // A mouse drags the empty strip the way a finger swipes it.
  function grab(event: PointerEvent) {
    if (event.pointerType === 'mouse') mouse.current = { x: event.clientX, left: scroller.current!.scrollLeft, moved: false }
  }
  function pull(event: PointerEvent) {
    const m = mouse.current
    if (!m || drag.current || !(event.buttons & 1)) return
    if (Math.abs(event.clientX - m.x) > 4) m.moved = true
    if (m.moved) scroller.current!.scrollLeft = m.left - (event.clientX - m.x)
  }

  const seek = (event: React.MouseEvent<HTMLDivElement>) => {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left
    onSeek(Math.min(total, Math.max(0, x / px)))
  }
  // Seconds between two labels, so they never touch.
  const every = [1, 2, 5, 10, 30, 60].find((s) => s * px >= 44) ?? 60

  return (
    <div className="studio-timeline-box">
      <div className="studio-timeline" ref={scroller} onScroll={scrolled} onPointerDown={grab} onPointerMove={pull}
        onClickCapture={(e) => { if (mouse.current?.moved) e.stopPropagation(); mouse.current = undefined }}
        onContextMenu={(e) => e.preventDefault()}>
        <div className="studio-pad" style={{ width: `calc(100% + ${total * px}px)` }}>
          <div className="studio-strip" ref={strips} style={{ width: total * px }}>
            <div className="studio-ruler" onClick={seek} role="slider" aria-label="Position" aria-valuemin={0} aria-valuemax={Math.round(total)} aria-valuenow={Math.round(time)} tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'ArrowLeft') onSeek(Math.max(0, time - 0.5)); if (e.key === 'ArrowRight') onSeek(Math.min(total, time + 0.5)) }}>
              {Array.from({ length: Math.floor(total / every) + 1 }, (_, i) => <span key={i} style={{ left: i * every * px }}>{i * every}s</span>)}
            </div>
            {ROWS.filter((row) => row === VIDEO_TRACK || shown.some((c) => c.trackId === row)).map((row) => (
              <div key={row} className="studio-row" onClick={(e) => { if (e.target === e.currentTarget) { onSelect(null); seek(e) } }}>
                {shown.filter((c) => c.trackId === row).map((clip) => {
                  const asset = assets.find((a) => a.id === clip.assetId)
                  const on = clip.id === selected
                  return (
                    <div key={clip.id} role="button" tabIndex={0} aria-pressed={on} aria-label={asset?.name ?? clip.text ?? 'Clip'}
                      className={`studio-clip ${row}${on ? ' on' : ''}${held === clip.id ? ' held' : ''}`}
                      style={{ left: clip.start * px, width: Math.max(12, clip.duration * px - 2), '--tile': `${TILE}px` } as CSSProperties}
                      onClick={() => onSelect(clip.id)} onKeyDown={(e) => { if (e.key === 'Enter') onSelect(clip.id) }}
                      onPointerDown={(e) => start(e, clip, 'move')} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}>
                      {row === VIDEO_TRACK ? <Filmstrip clip={clip} px={px} strip={strip(asset)} />
                        : row === AUDIO_TRACK ? <Wave clip={clip} px={px} waves={strip(asset)?.waves} /> : <span>{clip.text}</span>}
                      {on && <small>{clip.duration.toFixed(1)}s</small>}
                      {on && (['left', 'right'] as const).map((side) => (
                        <i key={side} className={`studio-handle ${side}`} onPointerDown={(e) => start(e, clip, side)} />
                      ))}
                    </div>
                  )
                })}
                {row === VIDEO_TRACK && !draft && pictures.slice(1).map((clip) => clip.id !== selected && (
                  <button key={clip.id} type="button" className={`studio-join${clip.transitionIn?.type && clip.transitionIn.type !== 'none' ? ' set' : ''}`}
                    style={{ left: clip.start * px }} aria-label="Transition" onClick={() => onJoin(clip)} />
                ))}
                {row === VIDEO_TRACK && (
                  <button type="button" className="studio-add" style={{ left: total * px + 8 }} aria-label="Add more" onClick={onAdd}><Plus size={20} /></button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="studio-line" />
      <div className="studio-zoom">
        <button type="button" aria-label="Zoom out" onClick={() => setPx(zoomed(px / 1.5))}><ZoomOut size={16} /></button>
        <button type="button" aria-label="Zoom in" onClick={() => setPx(zoomed(px * 1.5))}><ZoomIn size={16} /></button>
      </div>
    </div>
  )
}
