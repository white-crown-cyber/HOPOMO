import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Ban, ExternalLink, EyeOff, Flag, Globe, Link as LinkIcon, Lock, Pencil, Send, Share2, TextCursorInput, Trash2 } from 'lucide-react'
import { hidePost } from '../../shared/services/accountApi'
import { editPost } from '../../shared/services/postsApi'
import { absorbPosts } from '../../shared/services/sync'
import Menu from '../../shared/components/Menu'
import type { Post } from '../../shared/types/models'
import { plainText } from '../../shared/utils/plainText'
import { copyLink, copyPostText, sharePost } from './actions'
import SendModal from './SendModal'
import EditPostModal from './EditPostModal'
import Modal from '../../shared/components/Modal'
import { toast } from '../../shared/components/toast'
import { useAuth } from '../../shared/store/authStore'
import ReportModal from '../safety/ReportModal'
import BlockModal from '../safety/BlockModal'
import { removePost } from '../../shared/services/postsApi'
import { useApp, useMe, useUsers } from '../../shared/store/appStore'

// The "More" menu of a post. Used by the feed card and the Snips rail.
export default function PostMenu({ post, placement = 'down', vertical = true, className }: { post: Post; placement?: 'down' | 'left'; vertical?: boolean; className?: string }) {
  const [sending, setSending] = useState(false)
  const navigate = useNavigate()
  const own = useMe().id === post.authorId
  const authorName = useUsers().find((u) => u.id === post.authorId)?.name ?? 'this Signature'
  const forget = useApp((s) => s.forgetPost)
  const [dialog, setDialog] = useState<'edit' | 'delete' | 'report' | 'block'>()
  const signedIn = useAuth((s) => !!s.user)
  const [deleting, setDeleting] = useState(false)

  async function setAudience(visibility: 'public' | 'private') {
    try {
      absorbPosts([await editPost(post.id, { visibility })])
      toast(visibility === 'private' ? 'Only you can see this post now' : 'Everyone can see this post now')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save the post.')
    }
  }

  async function notInterested() {
    try {
      await hidePost(post.id)
      forget(post.id)
      toast('You will not see this post in your feed again.')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save.')
    }
  }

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
          { label: 'Edit post', icon: Pencil, onSelect: () => setDialog('edit') },
          post.visibility === 'private'
            ? { label: 'Show to everyone', icon: Globe, onSelect: () => void setAudience('public') }
            : { label: 'Make private (Only me)', icon: Lock, onSelect: () => void setAudience('private') },
        ] : []),
        { label: 'Send in Relay', icon: Send, onSelect: () => setSending(true) },
        { label: 'Share…', icon: Share2, onSelect: () => void sharePost(post.id) },
        { label: 'Copy link', icon: LinkIcon, onSelect: () => void copyLink(post.id) },
        ...(post.text ? [{ label: 'Copy text', icon: TextCursorInput, onSelect: () => void copyPostText(plainText(post.text)) }] : []),
        { label: 'Open post', icon: ExternalLink, onSelect: () => navigate(`/post/${post.id}`) },
        ...(own ? [{ label: 'Delete post', icon: Trash2, danger: true, onSelect: () => setDialog('delete') }] : []),
        ...(!own && signedIn ? [
          { label: 'Not interested', icon: EyeOff, onSelect: () => void notInterested() },
          { label: 'Report post', icon: Flag, onSelect: () => setDialog('report') },
          { label: 'Block this Signature', icon: Ban, danger: true, onSelect: () => setDialog('block') },
        ] : []),
      ]} />
      {dialog === 'edit' && <EditPostModal post={post} onClose={() => setDialog(undefined)} />}
      {dialog === 'delete' && (
        <Modal title="Delete this post?" onClose={() => setDialog(undefined)}>
          <p><strong>Warning:</strong> the post, its likes and its comments will be deleted forever. You cannot undo this.</p>
          <div className="row">
            <button className="button grow" onClick={() => setDialog(undefined)}>Cancel</button>
            <button className="button primary grow" disabled={deleting} onClick={() => void confirmDelete()}>Delete</button>
          </div>
        </Modal>
      )}
      {dialog === 'report' && <ReportModal type="post" targetId={post.id} onClose={() => setDialog(undefined)} />}
      {dialog === 'block' && <BlockModal userId={post.authorId} name={authorName} onClose={() => setDialog(undefined)} />}
      {sending && <SendModal postId={post.id} onClose={() => setSending(false)} />}
    </>
  )
}
