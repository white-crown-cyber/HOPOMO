// Shows what is under the line on the timeline. Text, stickers and the picture can be dragged with a finger.
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { createEngine, type Box } from '../../logic/engine'
import { end, VIDEO_TRACK } from '../../logic/clips'
import type { Clip, MediaAsset } from '../../types/editor.types'

interface Props {
  clips: Clip[]
  assets: MediaAsset[]
  time: number
  playing: boolean
  /** Entrances are drawn only while the video is moving. */
  moving: boolean
  width: number
  height: number
  selected: string | null
  onSelect: (id: string) => void
  onMove: (clip: Clip) => void
}

export default function Preview({ clips, assets, time, playing, moving, width, height, selected, onSelect, onMove }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const engine = useRef<ReturnType<typeof createEngine> | null>(null)
  const boxes = useRef<Box[]>([])
  const drag = useRef<{ clip: Clip; x: number; y: number; moved: boolean } | null>(null)
  const [dragged, setDragged] = useState<Clip>()
  const latest = useRef(() => {})

  const shown = dragged ? clips.map((c) => (c.id === dragged.id ? dragged : c)) : clips
  const total = Math.max(0, ...shown.map(end))
  const at = Math.min(time, Math.max(0, total - 0.01))

  const paint = useCallback(() => latest.current(), [])
  latest.current = () => {
    const context = canvas.current?.getContext('2d')
    if (!context || !engine.current) return
    // A video that was still busy seeking is sent on to the newest moment, so a fast swipe ends on the right picture.
    if (!playing) engine.current.sync(shown, assets, at, false)
    boxes.current = engine.current.draw(context, shown, assets, at, moving)
  }

  useEffect(() => {
    engine.current = createEngine(paint)
    paint()
    return () => { engine.current?.close(); engine.current = null }
  }, [paint])

  useEffect(() => {
    engine.current?.sync(shown, assets, at, playing)
    paint()
  })

  function point(event: PointerEvent) {
    const r = canvas.current!.getBoundingClientRect()
    return { x: ((event.clientX - r.left) / r.width) * canvas.current!.width, y: ((event.clientY - r.top) / r.height) * canvas.current!.height }
  }

  function down(event: PointerEvent) {
    const p = point(event)
    // Text and stickers are on top. The picture moves only once it is selected.
    const hit = [...boxes.current].reverse().find((b) => p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height)
    const clip = shown.find((c) => c.id === hit?.id)
    if (!clip) return
    if (clip.trackId === VIDEO_TRACK && clip.id !== selected) return onSelect(clip.id)
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { clip, ...p, moved: false }
  }

  function move(event: PointerEvent) {
    const d = drag.current
    if (!d) return
    const p = point(event)
    if (!d.moved && Math.hypot(p.x - d.x, p.y - d.y) < 8) return
    d.moved = true
    const limit = (v: number) => Math.max(-0.5, Math.min(0.5, v))
    setDragged({ ...d.clip, x: limit(d.clip.x + (p.x - d.x) / canvas.current!.width), y: limit(d.clip.y + (p.y - d.y) / canvas.current!.height) })
  }

  function up() {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (!d.moved) onSelect(d.clip.id)
    else if (dragged) onMove(dragged)
    setDragged(undefined)
  }

  return (
    <canvas ref={canvas} className="studio-frame" width={width / 2} height={height / 2} aria-label="Video preview"
      style={{ aspectRatio: `${width} / ${height}`, width: `min(100cqw, 100cqh * ${width / height})` }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
  )
}
