// Resizable bottom sheet. Default: opens at about half the screen; drag the handle up to expand, down to shrink or close.
// "fit": the sheet is only as tall as its content (menus). It follows the visible viewport, so the keyboard never covers the input.
// While open it hides the bottom navigation and publishes its height as --sheet-h, so Snips can shrink the video above it.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { X } from 'lucide-react'
import { useOverlayLock } from '../hooks/useOverlayLock'
import './bottom-sheet.css'

// initial: how tall the sheet opens, as a share of the screen (default 0.5).
interface Props { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; fit?: boolean; size?: 'half' | 'full' | 'auto'; initial?: number }

const FULL = 0.92
const CLOSE_BELOW = 0.25

export default function BottomSheet({ title, onClose, children, footer, fit = false, size = 'half', initial = 0.5 }: Props) {
  const HALF = initial
  useOverlayLock() // page behind: no scrolling, no taps
  const [view, setView] = useState({ h: window.innerHeight, inset: 0 })
  const [snap, setSnap] = useState<'half' | 'full'>(size === 'full' ? 'full' : 'half')
  const [closing, setClosing] = useState(false)
  const sheet = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; h: number; dy: number } | null>(null)
  // On Snips the video stays visible: no dimming, and the video makes room above the sheet.
  const dim = !useLocation().pathname.startsWith('/snips')

  useEffect(() => {
    const vv = window.visualViewport
    const update = () => setView({ h: vv?.height ?? window.innerHeight, inset: vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0 })
    update()
    vv?.addEventListener('resize', update)
    vv?.addEventListener('scroll', update)
    return () => { vv?.removeEventListener('resize', update); vv?.removeEventListener('scroll', update) }
  }, [])

  useEffect(() => {
    document.body.dataset.sheet = 'open'
    const root = document.documentElement
    const el = sheet.current!
    const publish = () => root.style.setProperty('--sheet-h', `${el.offsetHeight + view.inset}px`)
    const watcher = new ResizeObserver(publish)
    watcher.observe(el)
    publish()
    return () => {
      watcher.disconnect()
      delete document.body.dataset.sheet
      root.style.removeProperty('--sheet-h')
    }
  }, [view.inset])

  const close = () => { setClosing(true); document.documentElement.style.setProperty('--sheet-h', '0px'); window.setTimeout(onClose, 200) }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const height = (s: 'half' | 'full') => Math.min(view.h * (s === 'half' ? HALF : FULL), view.h - 12)

  function down(e: React.PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { y: e.clientY, h: sheet.current!.offsetHeight, dy: 0 }
    sheet.current!.style.transition = 'none'
  }
  function move(e: React.PointerEvent) {
    const d = drag.current
    if (!d) return
    d.dy = e.clientY - d.y
    if (fit) sheet.current!.style.transform = `translateY(${Math.max(0, d.dy)}px)`
    else sheet.current!.style.height = `${Math.max(60, Math.min(view.h - 12, d.h - d.dy))}px`
  }
  function up() {
    const d = drag.current
    const el = sheet.current
    if (!d || !el) return
    drag.current = null
    el.style.transition = ''
    if (fit) {
      el.style.transform = ''
      if (d.dy > 70) close()
      return
    }
    const h = el.offsetHeight
    if (h < view.h * CLOSE_BELOW) return close()
    const next = h > view.h * ((HALF + FULL) / 2) ? 'full' : 'half'
    el.style.height = `${height(next)}px` // animates to the snap point; React keeps the same value
    setSnap(next)
  }

  const style = fit ? { maxHeight: view.h * 0.8, bottom: view.inset } : { height: height(snap), bottom: view.inset }
  return createPortal(
    <div className={closing ? 'sheet-root closing' : 'sheet-root'}>
      <div className={dim ? 'sheet-scrim' : 'sheet-scrim clear'} onClick={close} />
      <div ref={sheet} className={fit ? 'sheet fit' : 'sheet'} role="dialog" aria-modal="true" aria-label={title} style={style}>
        <div className="sheet-grip" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <span className="sheet-handle" />
          <div className="sheet-head">
            <h2>{title}</h2>
            <button type="button" className="icon-button" aria-label="Close" onPointerDown={(e) => e.stopPropagation()} onClick={close}><X size={20} /></button>
          </div>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}