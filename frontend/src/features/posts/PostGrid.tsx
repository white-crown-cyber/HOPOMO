// Grid of post tiles: 3 columns on Profile, Explore and Search.
import { Link } from 'react-router-dom'
import { Picture } from '../../shared/components/Media'
import { PlayIcon } from '../../shared/icons/icons'
import type { Post } from '../../shared/types/models'
import { formatCount } from '../../shared/utils/format'
import { useApp } from '../../shared/store/appStore'

function previewText(value: string) { return value.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\\s+/g, ' ').trim() }

export default function PostGrid({ posts, columns = 3, ratio = '1' }: { posts: Post[]; columns?: 2 | 3; ratio?: string }) {
  const liked = useApp((s) => s.liked)
  return (
    <ul className={`post-grid c${columns}`}>
      {posts.map((p) => (
        <li key={p.id}>
          <Link to={`/post/${p.id}`} aria-label={p.text || 'Post'}>
            {p.kind === 'text' || (p.kind === 'video' && !p.poster)
              ? <span className="tile-text" style={{ aspectRatio: ratio }}>{previewText(p.text) || 'Video'}</span>
              : <Picture src={p.kind === 'video' ? p.poster : p.media} alt="" ratio={ratio} />}
            {p.kind === 'video' && <span className="tile-meta"><PlayIcon size={14} />{formatCount(p.likes + (liked.includes(p.id) ? 1 : 0))}</span>}
          </Link>
        </li>
      ))}
    </ul>
  )
}
