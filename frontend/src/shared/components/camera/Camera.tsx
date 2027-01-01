// Hopomo's camera: live colour filters, a round preview of each one, photos and video.
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { Images, ScanFace, Sparkles, SwitchCamera, X } from 'lucide-react'
import { createRenderer, FILTERS } from './filters'
import { drawScan, EFFECTS, type Point } from './effects'
import { faceFrom, loadFaceTracker } from './faceTracker'
import './camera.css'

interface Props {
  start?: 'photo' | 'video'
  only?: boolean // stay in the starting mode
  maxSeconds?: number
  onShot: (file: File) => void
  onGallery?: (files: File[]) => void
  onClose: () => void
}

// How much of the screen the picture takes. "Full" follows the screen's own shape.
const SHAPES = ['Full', '3:4', '1:1'] as const

const SCAN_MS = 1500
const LOST_MS = 2000 // a face gone this long is scanned again when it returns

// The small picture of an effect, drawn on a plain face.
function EffectIcon({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!
    ctx.clearRect(0, 0, 112, 112)
    ctx.fillStyle = '#8f8a9c'
    ctx.beginPath()
    ctx.ellipse(56, 68, 30, 38, 0, 0, Math.PI * 2)
    ctx.fill()
    EFFECTS[index].draw(ctx, { eyeL: { x: 44, y: 60 }, eyeR: { x: 68, y: 60 }, top: { x: 56, y: 38 }, nose: { x: 56, y: 74 }, chin: { x: 56, y: 104 }, width: 60 }, 0)
  }, [index])
  return <canvas ref={ref} width={112} height={112} />
}

const videoType = () => ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm']
  .find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t))

export default function Camera({ start = 'photo', only, maxSeconds = 180, onShot, onGallery, onClose }: Props) {
  const view = useRef<HTMLCanvasElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const thumbs = useRef<(HTMLCanvasElement | null)[]>([])
  const recorder = useRef<MediaRecorder | null>(null)
  const down = useRef<{ x: number; timer: number }>()
  const [mode, setMode] = useState(start)
  const [front, setFront] = useState(true)
  const [index, setIndex] = useState(0)
  const [amount, setAmount] = useState(100)
  const [compare, setCompare] = useState(false)
  const [shape, setShape] = useState(0)
  const [beauty, setBeauty] = useState(0)
  const [beautyOpen, setBeautyOpen] = useState(false)
  const [effect, setEffect] = useState(0)
  const [effectsOpen, setEffectsOpen] = useState(false)
  const [faceNote, setFaceNote] = useState('') // what the face scan is doing
  const face = useRef<{ find?: Awaited<ReturnType<typeof loadFaceTracker>>; scanned: number; lost: number }>({ scanned: 0, lost: 0 })
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const [seconds, setSeconds] = useState<number>() // set while recording
  const recording = seconds !== undefined
  const look = useRef({ index, amount, compare, front, beauty, shape, recording, effect })
  look.current = { index, amount, compare, front, beauty, shape, recording, effect }

  useEffect(() => {
    let stream: MediaStream | undefined
    let gone = false
    setReady(false)
    setError('')
    if (!navigator.mediaDevices?.getUserMedia) { setError('This browser cannot open the camera.'); return }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: front ? 'user' : 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } })
      .then((s) => {
        if (gone) { s.getTracks().forEach((t) => t.stop()); return }
        stream = s
        video.current!.srcObject = s
        void video.current!.play().catch(() => {})
      })
      .catch(() => { if (!gone) setError('Allow the camera for Hopomo in your browser settings, then open it again.') })
    return () => { gone = true; stream?.getTracks().forEach((t) => t.stop()) }
  }, [front])

  // The detector is fetched the first time an effect is chosen.
  const wantsFace = effect > 0
  useEffect(() => {
    if (!wantsFace) { setFaceNote(''); face.current.scanned = 0; return }
    if (face.current.find) return
    let gone = false
    setFaceNote('Getting the face scan ready…')
    loadFaceTracker()
      .then((find) => { face.current.find = find })
      .catch(() => { if (!gone) { setFaceNote(''); setEffect(0); setError('') ; setNotice('The face scan could not load. Check your connection and try again.') } })
    return () => { gone = true }
  }, [wantsFace])
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 4000)
    return () => window.clearTimeout(timer)
  }, [notice])

  // The big view draws every frame; the small previews a few times a second.
  useEffect(() => {
    const canvas = view.current!
    const small = document.createElement('canvas')
    small.width = small.height = 112
    const colours = document.createElement('canvas') // the filtered picture, before effects go on top
    const draw = createRenderer(colours)
    const screen = canvas.getContext('2d')!
    const drawSmall = createRenderer(small)
    if (!draw || !drawSmall) { setError('This phone cannot show camera filters.'); return }
    const square = document.createElement('canvas')
    square.width = square.height = 112
    let frame = 0
    let last = 0
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop)
      const source = video.current
      if (!source || source.readyState < 2 || !source.videoWidth) return
      const { index, amount, compare, front, beauty, shape, recording, effect } = look.current
      const wanted = shape === 1 ? 3 / 4 : shape === 2 ? 1 : canvas.clientWidth / canvas.clientHeight || 9 / 16
      const given = source.videoWidth / source.videoHeight
      const crop: [number, number] = given > wanted ? [wanted / given, 1] : [1, given / wanted]
      // The size stays as it is while recording, so the video does not break.
      if (!recording) {
        const width = Math.round(source.videoWidth * crop[0] / 2) * 2
        const height = Math.round(source.videoHeight * crop[1] / 2) * 2
        if (canvas.width !== width || canvas.height !== height) { canvas.width = colours.width = width; canvas.height = colours.height = height }
      }
      draw(source, FILTERS[index], compare ? 0 : amount / 100, front, compare ? 0 : beauty / 100, crop)
      screen.drawImage(colours, 0, 0)
      const state = face.current
      if (effect && !compare && state.find) {
        const found = state.find(source, now)
        if (found) {
          const points: Point[] = found.map((p) => ({
            x: (((front ? 1 - p.x : p.x) - 0.5) / crop[0] + 0.5) * canvas.width,
            y: ((p.y - 0.5) / crop[1] + 0.5) * canvas.height,
          }))
          if (!state.scanned || now - state.lost > LOST_MS) state.scanned = now
          state.lost = now
          // No scan while recording, so it does not end up in the video.
          const done = recording || matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : (now - state.scanned) / SCAN_MS
          if (done < 1) { drawScan(screen, points, done); setFaceNote('Scanning your face…') }
          else { EFFECTS[effect].draw(screen, faceFrom(points), now); setFaceNote('') }
        } else if (now - state.lost > 600) setFaceNote('Show your face to the camera')
      }
      setReady(true)
      if (now - last < 500) return
      last = now
      const side = Math.min(source.videoWidth, source.videoHeight)
      square.getContext('2d')!.drawImage(source, (source.videoWidth - side) / 2, (source.videoHeight - side) / 2, side, side, 0, 0, 112, 112)
      FILTERS.forEach((filter, i) => {
        drawSmall(square as unknown as HTMLVideoElement, filter, 1, front)
        thumbs.current[i]?.getContext('2d')!.drawImage(small, 0, 0)
      })
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [])

  useEffect(() => {
    if (!recording) return
    const timer = window.setInterval(() => setSeconds((s) => (s ?? 0) + 1), 1000)
    return () => window.clearInterval(timer)
  }, [recording])
  useEffect(() => { if ((seconds ?? 0) >= maxSeconds) recorder.current?.stop() }, [seconds, maxSeconds])

  // Closing in the middle of a recording throws it away.
  useEffect(() => () => {
    const active = recorder.current
    if (active && active.state !== 'inactive') { active.onstop = null; active.stop(); active.stream.getTracks().forEach((t) => t.stop()) }
    window.clearTimeout(down.current?.timer)
  }, [])

  function takePhoto() {
    view.current!.toBlob((blob) => { if (blob) onShot(new File([blob], 'hopomo-camera.jpg', { type: 'image/jpeg' })) }, 'image/jpeg', 0.92)
  }

  async function record() {
    if (recording) { recorder.current?.stop(); return }
    const type = videoType()
    if (!type || !view.current!.captureStream) { setError('This browser cannot record video here. Use the gallery.'); return }
    // Without the microphone the video is still recorded, just without sound.
    const sound = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => undefined)
    const stream = view.current!.captureStream(30)
    sound?.getAudioTracks().forEach((t) => stream.addTrack(t))
    const parts: Blob[] = []
    const active = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 4_000_000 })
    active.ondataavailable = (e) => { if (e.data.size) parts.push(e.data) }
    active.onstop = () => {
      stream.getTracks().forEach((t) => t.stop())
      setSeconds(undefined)
      const mp4 = type.startsWith('video/mp4')
      onShot(new File(parts, mp4 ? 'hopomo-camera.mp4' : 'hopomo-camera.webm', { type: mp4 ? 'video/mp4' : 'video/webm' }))
    }
    recorder.current = active
    active.start(1000)
    setSeconds(0)
  }

  const step = (by: number) => setIndex((i) => (i + by + FILTERS.length) % FILTERS.length)

  // Swipe to change the filter, hold to see the picture without it.
  function press(e: PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId)
    down.current = { x: e.clientX, timer: window.setTimeout(() => setCompare(true), 300) }
  }
  function release(e: PointerEvent) {
    const from = down.current
    down.current = undefined
    if (!from) return
    window.clearTimeout(from.timer)
    setCompare(false)
    const moved = e.clientX - from.x
    if (Math.abs(moved) > 40) step(moved < 0 ? 1 : -1)
  }

  useEffect(() => { thumbs.current[index]?.parentElement?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }) }, [index])

  return createPortal(
    <div className="camera" role="dialog" aria-modal="true" aria-label="Camera">
      <video ref={video} muted playsInline />
      <div className="camera-view" onPointerDown={press} onPointerUp={release} onPointerCancel={release} onContextMenu={(e) => e.preventDefault()}>
        <canvas ref={view} className={shape ? undefined : 'full'} aria-label={`Camera view, ${FILTERS[index].name} filter`} />
        {ready && <span key={compare ? 'compare' : index} className="camera-name">{compare ? 'Original' : FILTERS[index].name}</span>}
        {(notice || faceNote) && !error && <span className="camera-face" role="status">{notice || faceNote}</span>}
        {(error || !ready) && <p className="camera-note" role="status">{error || 'Opening the camera…'}</p>}
      </div>

      <div className="camera-top">
        <button type="button" aria-label="Close camera" onClick={onClose}><X size={24} /></button>
        {recording && <span className="camera-time">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>}
        <div className="camera-tools">
          <button type="button" aria-label="Switch camera" disabled={recording} onClick={() => setFront((f) => !f)}><SwitchCamera size={24} /></button>
          <button type="button" aria-label={`Picture shape: ${SHAPES[shape]}`} disabled={recording} onClick={() => setShape((s) => (s + 1) % SHAPES.length)}>{SHAPES[shape]}</button>
          <button type="button" aria-label="Face effects" aria-pressed={effectsOpen} className={effect ? 'used' : undefined} onClick={() => { setEffectsOpen((o) => !o); setBeautyOpen(false) }}><ScanFace size={22} /></button>
          <button type="button" aria-label="Beauty" aria-pressed={beautyOpen} className={beauty ? 'used' : undefined} onClick={() => setBeautyOpen((o) => !o)}><Sparkles size={22} /></button>
        </div>
      </div>

      <div className="camera-bottom">
        {beautyOpen ? (
          <label className="camera-amount">
            <span>Beauty</span>
            <input type="range" min={0} max={100} value={beauty} aria-label="Beauty strength" onChange={(e) => setBeauty(Number(e.target.value))} />
            <span>{beauty}%</span>
          </label>
        ) : index > 0 && (
          <label className="camera-amount">
            <span>{FILTERS[index].name}</span>
            <input type="range" min={0} max={100} value={amount} aria-label="Filter strength" onChange={(e) => setAmount(Number(e.target.value))} />
            <span>{amount}%</span>
          </label>
        )}
        {effectsOpen && (
          <div className="camera-filters" role="group" aria-label="Face effects">
            {EFFECTS.map((item, i) => (
              <button type="button" key={item.name} aria-pressed={i === effect} onClick={() => { face.current.scanned = 0; setEffect(i) }}>
                <EffectIcon index={i} />
                <span>{item.name}</span>
              </button>
            ))}
          </div>
        )}
        <div className="camera-filters" role="group" aria-label="Filters" hidden={effectsOpen}>
          {FILTERS.map((filter, i) => (
            <button type="button" key={filter.name} aria-pressed={i === index} onClick={() => setIndex(i)}>
              <canvas ref={(el) => { thumbs.current[i] = el }} width={112} height={112} />
              <span>{filter.name}</span>
            </button>
          ))}
        </div>
        <div className="camera-actions">
          {onGallery ? (
            <label className="camera-gallery">
              <Images size={24} aria-hidden="true" />
              <span>Gallery</span>
              <input type="file" accept="image/*,video/*" multiple disabled={recording} onChange={(e) => { const files = [...(e.target.files ?? [])]; if (files.length) onGallery(files) }} />
            </label>
          ) : <span />}
          <button type="button" className={`camera-shutter ${mode}${recording ? ' on' : ''}`} disabled={!ready || faceNote.startsWith('Scanning')} aria-label={mode === 'photo' ? 'Take photo' : recording ? 'Stop recording' : 'Record video'} onClick={mode === 'photo' ? takePhoto : () => void record()} />
          {only ? <span /> : (
            <button type="button" className="camera-mode" disabled={recording} onClick={() => setMode(mode === 'photo' ? 'video' : 'photo')}>
              {mode === 'photo' ? 'Video' : 'Photo'}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
