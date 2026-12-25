import { useState, type FormEvent } from 'react'
import Avatar from '../../shared/components/Avatar'
import EmojiText from '../../shared/components/EmojiText'
import { useApp, useUsers } from '../../shared/store/appStore'
import type { Post } from '../../shared/types/models'
import { timeAgo } from '../../shared/utils/format'

export default function Comments({ post }: { post: Post }) {
  const [text, setText] = useState('')
  const users = useUsers()
  const addComment = useApp((s) => s.addComment)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!text.trim()) return
    addComment(post.id, text.trim())
    setText('')
  }

  return (
    <div className="comments">
      {post.comments.length === 0 && <p className="muted">No comments yet. Start the conversation.</p>}
      <ul>
        {post.comments.map((c) => {
          const author = users.find((u) => u.id === c.authorId)!
          return (
            <li key={c.id} className="row">
              <Avatar user={author} size={28} />
              <p className="grow"><strong>{author.name}</strong> <EmojiText text={c.text} /> <span className="muted">{timeAgo(c.createdAt)}</span></p>
            </li>
          )
        })}
      </ul>
      <form className="row" onSubmit={submit}>
        <input className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a comment" aria-label="Add a comment" maxLength={300} />
        <button className="button" disabled={!text.trim()}>Send</button>
      </form>
    </div>
  )
}
