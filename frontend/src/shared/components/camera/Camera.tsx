// Hopomo's camera: live colour filters, a round preview of each one, photos and video.
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { Images, SwitchCamera, X } from 'lucide-react'
import { createRenderer, FILTERS } from './filters'
import './camera.css'

interface Props {
  start?: 'photo' | 'video'
  only?: boolean // stay in the starting mode
  maxSeconds?: number
  onShot: (file: File) => void
  onGallery?: (files: File[]) => void
  onClose: () => void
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
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const [seconds, setSeconds] = useState<number>() // set while recording
  const look = useRef({ index, amount, compare, front })
  look.current = { index, amount, compare, front }
  const recording = seconds !== undefined

  useEffect(() => {
    let stream: MediaStream | undefined
    let gone = false
    setReady(false)
    setError('')
    if (!navigator.mediaDevices?.getUserMedia) { setError('This browser cannot open the camera.'); return }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: front ? 'user' : 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } })
      .then((s) => {
        if (gone) { s.getTracks().forEach((t) => t.stop()); return }
        stream = s
        video.current!.srcObject = s
        void video.current!.play().catch(() => {})
      })
      .catch(() => { if (!gone) setError('Allow the camera for Hopomo in your browser settings, then open it again.') })
    return () => { gone = true; stream?.getTracks().forEach((t) => t.stop()) }
  }, [front])

  // The big view draws every frame; the small previews a few times a second.
  useEffect(() => {
    const canvas = view.current!
    const small = document.createElement('canvas')
    small.width = small.height = 112
    const draw = createRenderer(canvas)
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
      if (canvas.width !== source.videoWidth || canvas.height !== source.videoHeight) {
        canvas.width = source.videoWidth
        canvas.height = source.videoHeight
      }
      const { index, amount, compare, front } = look.current
      draw(source, FILTERS[index], compare ? 0 : amount / 100, front)
      setReady(true)
      if (now - last < 500) return
      last = now
      const side = Math.min(canvas.width, canvas.height)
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
        <canvas ref={view} aria-label={`Camera view, ${FILTERS[index].name} filter`} />
        {ready && <span key={compare ? 'compare' : index} className="camera-name">{compare ? 'Original' : FILTERS[index].name}</span>}
        {(error || !ready) && <p className="camera-note" role="status">{error || 'Opening the camera…'}</p>}
      </div>

      <div className="camera-top">
        <button type="button" aria-label="Close camera" onClick={onClose}><X size={24} /></button>
        {recording && <span className="camera-time">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>}
        <button type="button" aria-label="Switch camera" disabled={recording} onClick={() => setFront((f) => !f)}><SwitchCamera size={24} /></button>
      </div>

      <div className="camera-bottom">
        {index > 0 && (
          <label className="camera-amount">
            <span>{FILTERS[index].name}</span>
            <input type="range" min={0} max={100} value={amount} aria-label="Filter strength" onChange={(e) => setAmount(Number(e.target.value))} />
            <span>{amount}%</span>
          </label>
        )}
        <div className="camera-filters" role="group" aria-label="Filters">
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
          <button type="button" className={`camera-shutter ${mode}${recording ? ' on' : ''}`} disabled={!ready} aria-label={mode === 'photo' ? 'Take photo' : recording ? 'Stop recording' : 'Record video'} onClick={mode === 'photo' ? takePhoto : () => void record()} />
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
