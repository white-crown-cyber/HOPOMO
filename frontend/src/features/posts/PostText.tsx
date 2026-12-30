import { useState, type ReactNode } from 'react'

export default function PostText({ length, lines, children }: { length: number; lines: number; children: (className: string) => ReactNode }) {
  const [all, setAll] = useState(false)
  const long = length > 420 || lines > 8
  return (
    <>
      {children(long && !all ? 'clamped' : '')}
      {long && <button type="button" className="see-more" onClick={() => setAll(!all)}>{all ? 'Show less' : 'See more'}</button>}
    </>
  )
}
