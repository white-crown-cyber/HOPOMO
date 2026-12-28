// Tap a photo twice to like it: a short signature writes itself across the picture.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useApp } from '../../shared/store/appStore'
import './sign-to-like.css'

const DOUBLE_TAP_MS = 320

export default function SignToLike({ postId, children }: { postId: string; children: ReactNode }) {
  const last = useRef(0)
  const [signed, setSigned] = useState(0) // counts up, so every double tap draws again

  useEffect(() => {
    if (!signed) return
    const timer = setTimeout(() => setSigned(0), 1100)
    return () => clearTimeout(timer)
  }, [signed])

  function tap() {
    const now = Date.now()
    if (now - last.current > DOUBLE_TAP_MS) { last.current = now; return }
    last.current = 0
    const { liked, toggle } = useApp.getState()
    // A double tap only ever likes; it never takes a like back.
    if (!liked.includes(postId)) toggle('liked', postId)
    setSigned((n) => n + 1)
  }

  return (
    <div className="sign-to-like" onClick={tap}>
      {children}
      {signed > 0 && (
        <svg key={signed} viewBox="0 0 200 100" aria-hidden="true">
          <path pathLength="1" d="M18 66 C32 34 48 14 56 22 S46 78 56 76 S72 42 84 46 S80 72 94 68 S112 36 124 44 S118 74 134 68 S160 30 182 34" />
          <path pathLength="1" className="underline" d="M40 88 C82 80 132 80 172 72" />
        </svg>
      )}
    </div>
  )
}
