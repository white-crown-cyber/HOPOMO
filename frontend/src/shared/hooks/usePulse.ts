import { useCallback, useEffect, useRef, useState } from 'react'

// A short "just interacted" flag for click-triggered icon animations (send, share, bell, search).
export function usePulse(ms = 450): [boolean, () => void] {
  const [on, setOn] = useState(false)
  const timer = useRef<number>(undefined)
  const fire = useCallback(() => {
    window.clearTimeout(timer.current)
    setOn(false)
    requestAnimationFrame(() => {
      setOn(true)
      timer.current = window.setTimeout(() => setOn(false), ms)
    })
  }, [ms])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return [on, fire]
}
