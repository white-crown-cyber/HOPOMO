// Change the words of a post and who can see it.
import { useRef, useState } from 'react'
import EmojiPicker from '../../shared/components/EmojiPicker'
import Modal from '../../shared/components/Modal'
import { toast } from '../../shared/components/toast'
import { editPost } from '../../shared/services/postsApi'
import { absorbPosts } from '../../shared/services/sync'
import type { Post, Visibility } from '../../shared/types/models'
import RichTextEditor from '../create/RichTextEditor'
import AudienceSelector from '../create/AudienceSelector'

export default function EditPostModal({ post, onClose }: { post: Post; onClose: () => void }) {
  const [text, setText] = useState(post.text)
  const [visibility, setVisibility] = useState<Visibility>(post.visibility ?? 'public')
  const caption = useRef<HTMLTextAreaElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    setBusy(true)
    setError('')
    try {
      absorbPosts([await editPost(post.id, { text, visibility })])
      toast('Post saved')
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the post.')
      setBusy(false)
    }
  }

  return (
    <Modal title="Edit post" size="lg" onClose={onClose}>
      {post.kind === 'text'
        ? <RichTextEditor value={text} onChange={setText} disabled={busy} />
        : <><EmojiPicker target={caption} below /><textarea ref={caption} className="input" aria-label="Caption" maxLength={3000} value={text} onChange={(e) => setText(e.target.value)} /></>}
      <AudienceSelector value={visibility} onChange={setVisibility} />
      {error && <div className="error" role="alert">{error}</div>}
      <div className="row">
        <button className="button grow" onClick={onClose}>Cancel</button>
        <button className="button primary grow" disabled={busy} onClick={() => void save()}>{busy ? 'Saving...' : 'Save'}</button>
      </div>
    </Modal>
  )
}
