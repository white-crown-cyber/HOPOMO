// Comments for a post in a bottom sheet. Same component for Home and Snips.
import { useRef, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import EmojiPicker from '../../shared/components/EmojiPicker'
import Avatar from '../../shared/components/Avatar'
import BottomSheet from '../../shared/components/BottomSheet'
import { useMe, useUsers } from '../../shared/store/appStore'
import { useComments } from './useComments'
import type { Post } from '../../shared/types/models'
import { formatCount, timeAgo } from '../../shared/utils/format'

export default function CommentsSheet({ post, onClose }: { post: Post; onClose: () => void }) {
  const [text, setText] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const onSnips = useLocation().pathname.startsWith('/snips') // on Snips the sheet opens taller: more comments, video still visible above
  const users = useUsers()
  const me = useMe()
  const { comments, failed, sending, reload, send } = useComments(post.id)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!text.trim() || sending) return
    if (await send(text.trim())) setText('') // a failed comment stays in the box
  }

  return (
    <BottomSheet title={`Comments${comments.length ? ` · ${formatCount(comments.length)}` : ''}`} onClose={onClose} initial={onSnips ? 0.7 : 0.55} footer={<>
      <EmojiPicker target={field} />
      <form className="comment-form" onSubmit={submit}>
        <Avatar user={me} size={32} />
        <input ref={field} className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a comment" aria-label="Add a comment" maxLength={300} enterKeyHint="send" />
        <button className="button primary" disabled={!text.trim() || sending}>Post</button>
      </form>
    </>}>
      {failed ? (
        <div className="state"><h2>Couldn't load comments</h2><button type="button" className="button" onClick={reload}>Retry</button></div>
      ) : comments.length === 0 ? (
        <div className="state"><h2>No comments yet</h2><p>Start the conversation.</p></div>
      ) : (
        <ul className="comment-list">
          {comments.map((c) => {
            const author = users.find((u) => u.id === c.authorId) ?? me
            return (
              <li key={c.id} className="row">
                <Link className="comment-avatar" to={author.id === me.id ? '/signature' : `/signature/${author.id}`} aria-label={`${author.name}'s Signature`}><Avatar user={author} size={36} /></Link>
                <p className="grow"><Link to={author.id === me.id ? '/signature' : `/signature/${author.id}`}><strong>{author.name}</strong></Link> <span className="muted">{timeAgo(c.createdAt)}</span><br />{c.text}</p>
              </li>
            )
          })}
        </ul>
      )}
    </BottomSheet>
  )
}
