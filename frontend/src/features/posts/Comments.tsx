import { useRef, useState, type FormEvent } from 'react'
import EmojiPicker from '../../shared/components/EmojiPicker'
import { useComments } from './useComments'
import CommentList, { type ReplyTo } from './CommentList'
import type { Post } from '../../shared/types/models'

export default function Comments({ post }: { post: Post }) {
  const [text, setText] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const [replyTo, setReplyTo] = useState<ReplyTo>()
  const { comments, failed, sending, reload, send, like, more, loadingMore } = useComments(post.id)

  function reply(to: ReplyTo) {
    setReplyTo(to)
    field.current?.focus()
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!text.trim() || sending) return
    if (!(await send(text.trim(), replyTo?.id))) return // a failed comment stays in the box
    setText('')
    setReplyTo(undefined)
  }

  return (
    <div className="comments">
      {failed && <p className="muted">Couldn't load comments. <button type="button" className="link" onClick={reload}>Retry</button></p>}
      {!failed && comments.length === 0 && <p className="muted">No comments yet. Start the conversation.</p>}
      <CommentList comments={comments} onReply={reply} onLike={like} onMore={more} loadingMore={loadingMore} />
      {replyTo && <div className="replying">Replying to {replyTo.name}<button type="button" className="link" onClick={() => setReplyTo(undefined)}>Cancel</button></div>}
      <EmojiPicker target={field} />
      <form className="row" onSubmit={submit}>
        <input ref={field} className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a comment" aria-label="Add a comment" maxLength={300} />
        <button className="button" disabled={!text.trim() || sending}>Send</button>
      </form>
    </div>
  )
}
