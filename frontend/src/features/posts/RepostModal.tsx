// Repost, with a few words if you like. Only people you are Bonded with see that you reposted.
import { useRef, useState } from 'react'
import EmojiPicker from '../../shared/components/EmojiPicker'
import Modal from '../../shared/components/Modal'
import { toast } from '../../shared/components/toast'
import { useApp } from '../../shared/store/appStore'

export default function RepostModal({ postId, onClose }: { postId: string; onClose: () => void }) {
  const [note, setNote] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const repost = useApp((s) => s.repostWithNote)

  return (
    <Modal title="Repost" size="sm" onClose={onClose}>
      <p className="muted small">People you are Bonded with will see that you reposted this.</p>
      <EmojiPicker target={field} below />
      <textarea ref={field} className="input" aria-label="Your note" placeholder="Say how you feel (optional)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="row">
        <button className="button grow" onClick={onClose}>Cancel</button>
        <button className="button primary grow" onClick={() => { repost(postId, note.trim()); toast('Reposted'); onClose() }}>Repost</button>
      </div>
    </Modal>
  )
}
