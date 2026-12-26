import { useRef, useState, type FormEvent } from 'react'
import EmojiPicker from '../../shared/components/EmojiPicker'
import Avatar from '../../shared/components/Avatar'
import { useMe, useUsers } from '../../shared/store/appStore'
import { useComments } from './useComments'
import type { Post } from '../../shared/types/models'
import { timeAgo } from '../../shared/utils/format'

export default function Comments({ post }: { post: Post }) {
  const [text, setText] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const users = useUsers()
  const me = useMe()
  const { comments, failed, sending, reload, send } = useComments(post.id)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!text.trim() || sending) return
    if (await send(text.trim())) setText('') // a failed comment stays in the box
  }

  return (
    <div className="comments">
      {failed && <p className="muted">Couldn't load comments. <button type="button" className="link" onClick={reload}>Retry</button></p>}
      {!failed && comments.length === 0 && <p className="muted">No comments yet. Start the conversation.</p>}
      <ul>
        {comments.map((c) => {
          const author = users.find((u) => u.id === c.authorId) ?? me
          return (
            <li key={c.id} className="row">
              <Avatar user={author} size={28} />
              <p className="grow"><strong>{author.name}</strong> {c.text} <span className="muted">{timeAgo(c.createdAt)}</span></p>
            </li>
          )
        })}
      </ul>
      <form className="row" onSubmit={submit}>
        <input ref={field} className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a comment" aria-label="Add a comment" maxLength={300} />
        <EmojiPicker target={field} />
        <button className="button" disabled={!text.trim() || sending}>Send</button>
      </form>
    </div>
  )
}
