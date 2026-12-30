// Quick Create: hold 300ms (or tap / Enter) to open. Stays open after release.
// Open state lives in history, so the Back button closes it.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { Film, Image, Type, Video } from 'lucide-react'
import { useOverlayLock } from '../../shared/hooks/useOverlayLock'
import { PlusIcon, SnipsIcon } from '../../shared/icons/icons'
import './quick-create.css'

const HOLD_MS = 300
const MOVE_LIMIT = 10
const options = [
  { kind: 'photo', label: 'Photo post', Icon: Image },
  { kind: 'text', label: 'Text post', Icon: Type },
  { kind: 'video', label: 'Short video', Icon: Video }, // goes to the Home feed
  { kind: 'snips', label: 'Snips', Icon: SnipsIcon },
  { kind: 'editor', label: 'Open editor', Icon: Film },
]

export default function QuickCreate() {
  const location = useLocation()
  const navigate = useNavigate()
  const open = !!(location.state as { create?: boolean } | null)?.create
  const timer = useRef<number>(undefined)
  const start = useRef({ x: 0, y: 0 })
  const handled = useRef(false) // ignore the click that follows a hold or a drag
  const swipeY = useRef<number | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const [anchor, setAnchor] = useState<CSSProperties>({}) // wide screens: the panel sits beside the button in the sidebar
  useOverlayLock(open) // page behind the panel: no taps, no scrolling

  const cancel = () => window.clearTimeout(timer.current)
  const show = () => navigate(location.pathname + location.search, { state: { create: true } })
  const hide = () => navigate(-1)

  function down(event: PointerEvent) {
    if (event.button !== 0 || open) return
    handled.current = false
    start.current = { x: event.clientX, y: event.clientY }
    cancel()
    timer.current = window.setTimeout(() => { handled.current = true; show() }, HOLD_MS)
  }

  function move(event: PointerEvent) {
    if (Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y) > MOVE_LIMIT) {
      cancel()
      handled.current = true
    }
  }

  useLayoutEffect(() => {
    const rect = button.current?.getBoundingClientRect()
    if (!open || !rect || window.innerWidth < 768) return setAnchor({})
    setAnchor({ left: rect.right + 12, bottom: Math.max(12, window.innerHeight - rect.bottom) })
  }, [open])
  useEffect(() => cancel, [])
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { navigate(-1); button.current?.focus() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, navigate])

  return (
    <>
      {open && createPortal(
        <>
          <div className="qc-backdrop" onClick={hide} />
          <div className="qc-menu" role="dialog" aria-label="Quick Create" style={anchor}
            onPointerDown={(e) => { swipeY.current = e.clientY }}
            onPointerUp={(e) => { if (swipeY.current !== null && e.clientY - swipeY.current > 50) hide(); swipeY.current = null }}>
            <div className="qc-grip" />
            {options.map(({ kind, label, Icon }) => {
              const go = kind === 'editor' ? () => navigate('/editor', { replace: true }) : () => navigate(kind === 'snips' ? '/create/video?to=snips' : `/create/${kind}`, { replace: true })
              return <button key={kind} onClick={go}>
                <Icon size={20} aria-hidden="true" />{label}
              </button>
            })}
          </div>
        </>,
        document.body,
      )}
      <button ref={button} className={open ? 'qc-button lifted' : 'qc-button'} aria-label="Create" aria-expanded={open}
        onPointerDown={down} onPointerMove={move} onPointerUp={cancel} onPointerCancel={cancel} onPointerLeave={cancel}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          if (e.detail === 0 || !handled.current) { if (open) hide(); else show() }
          handled.current = false
        }}>
        <PlusIcon size={28} />
      </button>
    </>
  )
}
