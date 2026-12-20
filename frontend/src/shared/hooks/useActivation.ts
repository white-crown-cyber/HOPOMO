import { useEffect, useRef, useState } from 'react'

// True for a moment after something becomes active through a user action (not when the page first loads in that state).
export function useActivation(active: boolean, ms = 1800) {
  const previous = useRef(active)
  const [fresh, setFresh] = useState(false)
  useEffect(() => {
    if (previous.current === active) return
    previous.current = active
    if (!active) { setFresh(false); return }
    setFresh(true)
    const timer = window.setTimeout(() => setFresh(false), ms)
    return () => window.clearTimeout(timer)
  }, [active, ms])
  return fresh
}
