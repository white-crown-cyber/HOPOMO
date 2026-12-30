// Several photos in one post: swipe sideways. The first photo sets the height, the others fit inside it.
import { useState } from 'react'
import { Picture } from '../../shared/components/Media'

export default function Photos({ photos, alt }: { photos: string[]; alt: string }) {
  const [at, setAt] = useState(0)
  if (photos.length < 2) return <Picture src={photos[0]} alt={alt} />
  return (
    <div className="media photos">
      <div className="photos-strip" onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {photos.map((src, i) => <img key={src} src={src} alt={`${alt}, ${i + 1} of ${photos.length}`} loading={i ? 'lazy' : 'eager'} />)}
      </div>
      <span className="photos-count">{at + 1}/{photos.length}</span>
      <span className="photos-dots" aria-hidden="true">{photos.map((src, i) => <i key={src} className={i === at ? 'on' : undefined} />)}</span>
    </div>
  )
}
