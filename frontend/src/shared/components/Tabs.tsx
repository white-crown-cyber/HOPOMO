// Tab row. When the buttons do not fit, the row scrolls sideways, fades out at the edge that has more,
// and keeps the selected tab in view. (The fade is drawn by .tabs.fade-start / .fade-end in app.css.)
import { useEffect, useRef, useState, type ReactNode } from 'react'

interface Props<T extends string> {
  label: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  variant?: 'line' | 'pills' | 'segmented'
  badges?: Partial<Record<T, number>>
  className?: string
  faces?: Partial<Record<T, ReactNode>> // a small picture beside a label
}

export default function Tabs<T extends string>({ label, options, value, onChange, variant = 'line', badges, className, faces }: Props<T>) {
  const row = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: false, end: false })

  useEffect(() => {
    const el = row.current
    if (!el) return
    const measure = () => setEdges((old) => {
      const next = { start: el.scrollLeft > 4, end: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 }
      return old.start === next.start && old.end === next.end ? old : next
    })
    measure()
    el.addEventListener('scroll', measure, { passive: true })
    const watcher = new ResizeObserver(measure)
    watcher.observe(el)
    return () => { el.removeEventListener('scroll', measure); watcher.disconnect() }
  }, [options.length])

  // Bring the selected tab into view (only sideways, never scrolls the page).
  useEffect(() => {
    const el = row.current
    const active = el?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!el || !active) return
    const left = active.offsetLeft - 24
    const right = active.offsetLeft + active.offsetWidth + 24 - el.clientWidth
    if (left < el.scrollLeft) el.scrollTo({ left: Math.max(0, left), behavior: 'smooth' })
    else if (right > el.scrollLeft) el.scrollTo({ left: right, behavior: 'smooth' })
  }, [value])

  const classes = ['tabs', `tabs-${variant}`, edges.start && 'fade-start', edges.end && 'fade-end', className].filter(Boolean).join(' ')
  return (
    <div ref={row} className={classes} role="group" aria-label={label}>
      {options.map((option) => {
        const badge = badges?.[option]
        return (
          <button
            type="button"
            key={option}
            className="tab-button"
            aria-pressed={value === option}
            onClick={() => onChange(option)}
          >
            {option}
            {faces?.[option]}
            {!!badge && <span className="tab-badge">{badge}</span>}
          </button>
        )
      })}
    </div>
  )
}
