import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Menu from '../../shared/components/Menu'
import type { Post } from '../../shared/types/models'
import { plainText } from '../../shared/utils/plainText'
import { copyLink, copyPostText, sharePost } from './actions'
import SendModal from './SendModal'
import EditPostModal from './EditPostModal'
import Modal from '../../shared/components/Modal'
import { toast } from '../../shared/components/toast'
import { removePost } from '../../shared/services/postsApi'
import { useApp, useMe } from '../../shared/store/appStore'

// The "More" menu of a post. Used by the feed card and the Snips rail.
export default function PostMenu({ post, placement = 'down', vertical = true, className }: { post: Post; placement?: 'down' | 'left'; vertical?: boolean; className?: string }) {
  const [sending, setSending] = useState(false)
  const navigate = useNavigate()
  const own = useMe().id === post.authorId
  const forget = useApp((s) => s.forgetPost)
  const [dialog, setDialog] = useState<'edit' | 'delete'>()
  const [deleting, setDeleting] = useState(false)

  async function confirmDelete() {
    setDeleting(true)
    try {
      await removePost(post.id)
      setDialog(undefined)
      forget(post.id)
      toast('Post deleted')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not delete the post.')
      setDeleting(false)
    }
  }
  return (
    <>
      <Menu label="More" placement={placement} vertical={vertical} className={className} sheet={placement === 'left'} items={[
        ...(own ? [
          { label: 'Edit post', onSelect: () => setDialog('edit') },
          { label: 'Delete post', onSelect: () => setDialog('delete') },
        ] : []),
        { label: 'Send in Relay', onSelect: () => setSending(true) },
        { label: 'Share…', onSelect: () => void sharePost(post.id) },
        { label: 'Copy link', onSelect: () => void copyLink(post.id) },
        ...(post.text ? [{ label: 'Copy text', onSelect: () => void copyPostText(plainText(post.text)) }] : []),
        { label: 'Open post', onSelect: () => navigate(`/post/${post.id}`) },
      ]} />
      {dialog === 'edit' && <EditPostModal post={post} onClose={() => setDialog(undefined)} />}
      {dialog === 'delete' && (
        <Modal title="Delete this post?" onClose={() => setDialog(undefined)}>
          <p>Its likes and comments go with it. This cannot be undone.</p>
          <div className="row">
            <button className="button grow" onClick={() => setDialog(undefined)}>Cancel</button>
            <button className="button primary grow" disabled={deleting} onClick={() => void confirmDelete()}>Delete</button>
          </div>
        </Modal>
      )}
      {sending && <SendModal postId={post.id} onClose={() => setSending(false)} />}
    </>
  )
}
