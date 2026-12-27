// Pick any highlight colour: the angle chooses the hue, the distance from the middle chooses the strength.
// Every colour is light enough for dark words to stay readable on it.
import { useState, type PointerEvent } from 'react'

function toHex(hue: number, strength: number) {
  const light = 0.97 - 0.25 * strength
  const spread = 0.9 * Math.min(light, 1 - light)
  const channel = (n: number) => {
    const k = (n + hue / 30) % 12
    const value = light - spread * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(value * 255).toString(16).padStart(2, '0')
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`
}

export default function ColorWheel({ onPick, onClear }: { onPick: (color: string) => void; onClear: () => void }) {
  const [point, setPoint] = useState({ x: 50, y: 20 })
  const [color, setColor] = useState(() => toHex(0, 0.6))
  const [dragging, setDragging] = useState(false)

  function read(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const dx = event.clientX - box.left - box.width / 2
    const dy = event.clientY - box.top - box.height / 2
    const radius = box.width / 2
    const distance = Math.min(Math.hypot(dx, dy), radius)
    const angle = Math.atan2(dx, -dy) // 0 at the top, clockwise, the same as the drawn wheel
    setPoint({ x: 50 + (Math.sin(angle) * distance * 50) / radius, y: 50 - (Math.cos(angle) * distance * 50) / radius })
    const next = toHex(((angle * 180) / Math.PI + 360) % 360, distance / radius)
    setColor(next)
    return next
  }

  return (
    <div className="color-wheel" onMouseDown={(e) => e.preventDefault()}>
      <div className="wheel" role="application" aria-label="Color wheel"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); read(e) }}
        onPointerMove={(e) => { if (dragging) read(e) }}
        onPointerUp={(e) => { setDragging(false); onPick(read(e)) }}
        onPointerCancel={() => setDragging(false)}>
        <span className="wheel-dot" style={{ left: `${point.x}%`, top: `${point.y}%`, background: color }} />
      </div>
      <div className="wheel-actions">
        <button type="button" className="button" onClick={() => onPick(color)}><span className="wheel-swatch" style={{ background: color }} /> Highlight</button>
        <button type="button" className="link" onClick={onClear}>Remove highlight</button>
      </div>
    </div>
  )
}
