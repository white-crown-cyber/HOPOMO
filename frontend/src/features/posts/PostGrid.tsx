// Grid of post tiles: 3 columns on Profile, Explore and Search.
import { Link } from 'react-router-dom'
import { Picture } from '../../shared/components/Media'
import { PlayIcon } from '../../shared/icons/icons'
import type { Post } from '../../shared/types/models'
import { plainText } from '../../shared/utils/plainText'
import { formatCount } from '../../shared/utils/format'
import { Images } from 'lucide-react'

export default function PostGrid({ posts, columns = 3, ratio = '1' }: { posts: Post[]; columns?: 2 | 3; ratio?: string }) {
  return (
    <ul className={`post-grid c${columns}`}>
      {posts.map((p) => (
        <li key={p.id}>
          <Link to={`/post/${p.id}`} aria-label={plainText(p.text) || 'Post'}>
            {p.kind === 'text'
              ? <span className="tile-text" style={{ aspectRatio: ratio }}>{plainText(p.text)}</span>
              : p.kind === 'video'
                // The video itself, so a frame shows even when the preview picture is missing.
                ? <span className="tile-video" style={{ aspectRatio: ratio }}><video src={`${p.media}#t=0.5`} poster={p.poster} muted playsInline preload="metadata" tabIndex={-1} /></span>
                : <Picture src={p.media} alt="" ratio={ratio} />}
            {p.kind === 'video' && <span className="tile-meta"><PlayIcon size={14} />{formatCount(p.views ?? 0)}</span>}
            {!!p.more?.length && <span className="tile-meta"><Images size={14} aria-label="Several photos" /></span>}
          </Link>
        </li>
      ))}
    </ul>
  )
}
