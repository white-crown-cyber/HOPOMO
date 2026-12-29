// Comments for a post in a bottom sheet. Same component for Home and Snips.
import { useRef, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
import EmojiPicker from '../../shared/components/EmojiPicker'
import Avatar from '../../shared/components/Avatar'
import BottomSheet from '../../shared/components/BottomSheet'
import { useMe } from '../../shared/store/appStore'
import { useComments } from './useComments'
import CommentList, { type ReplyTo } from './CommentList'
import type { Post } from '../../shared/types/models'
import { formatCount } from '../../shared/utils/format'

export default function CommentsSheet({ post, onClose }: { post: Post; onClose: () => void }) {
  const [text, setText] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const onSnips = useLocation().pathname.startsWith('/snips') // on Snips the sheet opens taller: more comments, video still visible above
  const me = useMe()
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
    <BottomSheet title={`Comments${comments.length ? ` · ${formatCount(comments.length)}${more ? '+' : ''}` : ''}`} onClose={onClose} initial={onSnips ? 0.7 : 0.55} footer={<>
      {replyTo && <div className="replying">Replying to {replyTo.name}<button type="button" className="link" onClick={() => setReplyTo(undefined)}>Cancel</button></div>}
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
        <CommentList comments={comments} onReply={reply} onLike={like} onMore={more} loadingMore={loadingMore} />
      )}
    </BottomSheet>
  )
}
