// Small dropdown. It is drawn in a layer above the page (never clipped by a parent) and placed to fit the screen:
// below the button when there is room, above it when there is not, always inside the viewport.
// A tap anywhere else closes it (and does nothing else). Escape closes it too.
// "sheet": the items open in a bottom sheet instead (used over Snips video).
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { LucideIcon } from 'lucide-react'
import { MoreIcon } from '../icons/icons'
import BottomSheet from './BottomSheet'
import './menu.css'

interface Props {
  label: string
  items: { label: string; icon: LucideIcon; danger?: boolean; onSelect: () => void }[]
  placement?: 'down' | 'left'
  vertical?: boolean
  className?: string
  sheet?: boolean
}

const GAP = 8
const MARGIN = 8

export default function Menu({ label, items, placement = 'down', vertical = true, className, sheet = false }: Props) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number; origin: string } | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)

  const close = (refocus = false) => { setOpen(false); setPos(null); if (refocus) button.current?.focus() }

  // Measure the list, then place it. Runs again when the window changes size or the page scrolls.
  useLayoutEffect(() => {
    if (!open || sheet) return
    const place = () => {
      const trigger = button.current?.getBoundingClientRect()
      const menu = list.current
      if (!trigger || !menu) return
      const { offsetWidth: w, offsetHeight: h } = menu
      const vw = window.innerWidth
      const vh = window.visualViewport?.height ?? window.innerHeight
      const below = vh - trigger.bottom - GAP - MARGIN
      const above = trigger.top - GAP - MARGIN
      const up = below < h && above > below // not enough room under the button, and more room above
      const top = up ? Math.max(MARGIN, trigger.top - GAP - h) : Math.min(trigger.bottom + GAP, Math.max(MARGIN, vh - h - MARGIN))
      const left = Math.min(Math.max(MARGIN, trigger.right - w), Math.max(MARGIN, vw - w - MARGIN)) // right edges line up
      setPos({ top, left, origin: `${up ? 'bottom' : 'top'} right` })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    window.visualViewport?.addEventListener('resize', place)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
      window.visualViewport?.removeEventListener('resize', place)
    }
  }, [open, sheet])

  useEffect(() => {
    if (!open || sheet) return
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') close(true) }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [open, sheet])

  return (
    <div className={`menu ${placement}${className ? ' ' + className : ''}`}>
      <button ref={button} className="icon-button" aria-label={label} aria-expanded={open} aria-haspopup="menu" onClick={() => (open ? close() : setOpen(true))}>
        <MoreIcon size={22} vertical={vertical} />
      </button>
      {open && sheet && (
        <BottomSheet title={label} fit onClose={() => setOpen(false)}>
          {items.map((item) => <button key={item.label} className={item.danger ? 'sheet-item menu-item danger' : 'sheet-item menu-item'} onClick={() => { setOpen(false); item.onSelect() }}><item.icon size={18} aria-hidden="true" />{item.label}</button>)}
        </BottomSheet>
      )}
      {open && !sheet && createPortal(
        <>
          <div className="menu-catcher" onPointerDown={(e) => { e.preventDefault(); close() }} />
          <ul ref={list} role="menu" aria-label={label} className="menu-pop"
            style={{ top: pos?.top ?? 0, left: pos?.left ?? 0, transformOrigin: pos?.origin, visibility: pos ? 'visible' : 'hidden' }}>
            {items.map((item) => <li key={item.label}><button role="menuitem" className={item.danger ? 'menu-item danger' : 'menu-item'} onClick={() => { close(); item.onSelect() }}><item.icon size={17} aria-hidden="true" />{item.label}</button></li>)}
          </ul>
        </>,
        document.body,
      )}
    </div>
  )
}
