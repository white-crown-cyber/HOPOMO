import { useEffect, useState } from 'react'

// Smart header: hides after scrolling down a little, comes back on the first upward scroll. No scroll-to-top needed.
export function useScrollHide(): boolean {
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    let last = window.scrollY
    let acc = 0
    let frame = 0
    const tick = () => {
      frame = 0
      const y = Math.max(0, window.scrollY)
      const delta = y - last
      last = y
      if (y < 24) { acc = 0; return setHidden(false) }
      if (Math.sign(delta) !== Math.sign(acc)) acc = 0 // direction changed
      acc += delta
      if (acc > 14) setHidden(true)
      else if (acc < -8) setHidden(false)
    }
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(tick) }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame) }
  }, [])
  return hidden
}
