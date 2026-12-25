// Comments for a post in a bottom sheet. Same component for Home and Snips.
import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Avatar from '../../shared/components/Avatar'
import EmojiText from '../../shared/components/EmojiText'
import BottomSheet from '../../shared/components/BottomSheet'
import { useApp, useMe, useUsers } from '../../shared/store/appStore'
import type { Post } from '../../shared/types/models'
import { formatCount, timeAgo } from '../../shared/utils/format'

export default function CommentsSheet({ post, onClose }: { post: Post; onClose: () => void }) {
  const [text, setText] = useState('')
  const onSnips = useLocation().pathname.startsWith('/snips') // on Snips the sheet opens taller: more comments, video still visible above
  const users = useUsers()
  const me = useMe()
  const addComment = useApp((s) => s.addComment)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!text.trim()) return
    addComment(post.id, text.trim())
    setText('')
  }

  return (
    <BottomSheet title={`Comments${post.comments.length ? ` · ${formatCount(post.comments.length)}` : ''}`} onClose={onClose} initial={onSnips ? 0.7 : 0.55} footer={
      <form className="comment-form" onSubmit={submit}>
        <Avatar user={me} size={32} />
        <input className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a comment" aria-label="Add a comment" maxLength={300} enterKeyHint="send" />
        <button className="button primary" disabled={!text.trim()}>Post</button>
      </form>
    }>
      {post.comments.length === 0 ? (
        <div className="state"><h2>No comments yet</h2><p>Start the conversation.</p></div>
      ) : (
        <ul className="comment-list">
          {post.comments.map((c) => {
            const author = users.find((u) => u.id === c.authorId)!
            return (
              <li key={c.id} className="row">
                <Link className="comment-avatar" to={author.id === 'me' ? '/signature' : `/signature/${author.id}`} aria-label={`${author.name}'s Signature`}><Avatar user={author} size={36} /></Link>
                <p className="grow"><Link to={author.id === 'me' ? '/signature' : `/signature/${author.id}`}><strong>{author.name}</strong></Link> <span className="muted">{timeAgo(c.createdAt)}</span><br /><EmojiText text={c.text} /></p>
              </li>
            )
          })}
        </ul>
      )}
    </BottomSheet>
  )
}
