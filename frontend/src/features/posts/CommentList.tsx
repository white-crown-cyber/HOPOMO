// Comments with their replies underneath (one level). Used under a post and in the bottom sheet.
import { linkParts } from '../../shared/components/Links'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart } from 'lucide-react'
import Avatar from '../../shared/components/Avatar'
import { useMe, useUsers } from '../../shared/store/appStore'
import ReportModal from '../safety/ReportModal'
import type { Comment } from '../../shared/types/models'
import { timeAgo } from '../../shared/utils/format'

export interface ReplyTo { id: string; name: string }

interface Props { comments: Comment[]; onReply: (to: ReplyTo) => void; onLike: (id: string) => void; onMore?: () => void; loadingMore?: boolean }

export default function CommentList({ comments, onReply, onLike, onMore, loadingMore }: Props) {
  const [reporting, setReporting] = useState<string>()
  const users = useUsers()
  const me = useMe()

  function row(c: Comment, reply: boolean) {
    const author = users.find((u) => u.id === c.authorId) ?? me
    const to = author.id === me.id ? '/signature' : `/signature/${author.id}`
    return (
      <div className={reply ? 'comment is-reply' : 'comment'}>
        <Link className="comment-face" to={to} aria-label={`${author.name}'s Signature`}><Avatar user={author} size={reply ? 28 : 36} /></Link>
        <div className="comment-body">
          <p><Link to={to}><strong>{author.name}</strong></Link> <span className="muted">{timeAgo(c.createdAt)}</span><br />{linkParts(c.text)}</p>
          <button type="button" className="comment-action" onClick={() => onReply({ id: c.id, name: author.name })}>Reply</button>
          {c.authorId !== me.id && <button type="button" className="comment-action" onClick={() => setReporting(c.id)}>Report</button>}
        </div>
        <button type="button" className={c.likedByMe ? 'comment-like on' : 'comment-like'} aria-pressed={!!c.likedByMe}
          aria-label={`Like the comment by ${author.name}`} onClick={() => onLike(c.id)}>
          <Heart size={16} aria-hidden="true" />{!!c.likes && <span>{c.likes}</span>}
        </button>
      </div>
    )
  }

  return (
    <>
    <ul className="comment-list">
      {comments.filter((c) => !c.parentId).map((c) => (
        <li key={c.id}>
          {row(c, false)}
          {comments.filter((r) => r.parentId === c.id).map((r) => <div key={r.id}>{row(r, true)}</div>)}
        </li>
      ))}
    </ul>
    {onMore && <button type="button" className="link more-comments" disabled={loadingMore} onClick={onMore}>{loadingMore ? 'Loading…' : 'Show more comments'}</button>}
    {reporting && <ReportModal type="comment" targetId={reporting} onClose={() => setReporting(undefined)} />}
    </>
  )
}
