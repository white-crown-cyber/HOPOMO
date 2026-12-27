// Like, Comment, Repost, Send and Bookmark for one post.
// "row" sits under a feed post; "stack" is the vertical column on Snips.
import { useState, type ReactNode } from 'react'
import { BookmarkIcon, CommentIcon, LikeIcon, RepostIcon, SendIcon } from '../../shared/icons/icons'
import { usePulse } from '../../shared/hooks/usePulse'
import { useActivation } from '../../shared/hooks/useActivation'
import { useApp } from '../../shared/store/appStore'
import { usePostCache } from '../../shared/store/postCache'
import type { Post } from '../../shared/types/models'
import { formatCount } from '../../shared/utils/format'
import SendModal from './SendModal'
import RepostModal from './RepostModal'

interface Props {
  post: Post
  layout?: 'row' | 'stack'
  commentsOpen?: boolean
  onComments: () => void
  children?: ReactNode // extra rail items (the More menu)
}

export default function PostActions({ post, layout = 'row', commentsOpen = false, onComments, children }: Props) {
  const liked = useApp((s) => s.liked.includes(post.id))
  const reposted = useApp((s) => s.reposted.includes(post.id))
  const saved = useApp((s) => s.saved.includes(post.id))
  const toggle = useApp((s) => s.toggle)
  const [sending, setSending] = useState(false)
  const [reposting, setReposting] = useState(false)
  const freshLiked = useActivation(liked)
  const [sendOn, pulseSend] = usePulse(350)
  const freshReposted = useActivation(reposted)
  const freshSaved = useActivation(saved)
  const freshComments = useActivation(commentsOpen)

  const loaded = usePostCache((s) => s.comments[post.id])
  const commentTotal = loaded?.length ?? post.commentCount ?? post.comments.length
  const likes = post.likes + (liked ? 1 : 0)
  const reposts = post.reposts + (reposted ? 1 : 0)

  return (
    <div className={`actions-bar ${layout}`}>
      <button className={liked ? 'act on' : 'act'} aria-pressed={liked} aria-label="Like" onClick={() => toggle('liked', post.id)}>
        <LikeIcon size={layout === 'stack' ? 30 : 26} active={liked} fresh={freshLiked} /><span>{formatCount(likes)}</span>
      </button>
      <button className={commentsOpen ? 'act on' : 'act'} aria-expanded={commentsOpen} aria-label="Comments" onClick={onComments}>
        <CommentIcon size={layout === 'stack' ? 30 : 26} active={commentsOpen} fresh={freshComments} /><span>{formatCount(commentTotal)}</span>
      </button>
      <button className={reposted ? 'act on' : 'act'} aria-pressed={reposted} aria-label="Repost" onClick={() => (reposted ? toggle('reposted', post.id) : setReposting(true))}>
        <RepostIcon size={layout === 'stack' ? 30 : 26} active={reposted} fresh={freshReposted} /><span>{formatCount(reposts)}</span>
      </button>
      {layout === 'row' && (
        <button className="act" aria-label="Send" onClick={() => { pulseSend(); setSending(true) }}><SendIcon size={24} fresh={sendOn} /></button>
      )}
      <button className={saved ? 'act on push' : 'act push'} aria-pressed={saved} aria-label="Bookmark" onClick={() => toggle('saved', post.id)}>
        <BookmarkIcon size={layout === 'stack' ? 30 : 26} active={saved} fresh={freshSaved} />
      </button>
      {children}
      {reposting && <RepostModal postId={post.id} onClose={() => setReposting(false)} />}
      {sending && <SendModal postId={post.id} onClose={() => setSending(false)} />}
    </div>
  )
}
