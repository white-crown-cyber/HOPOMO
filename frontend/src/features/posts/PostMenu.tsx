import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Menu from '../../shared/components/Menu'
import type { Post } from '../../shared/types/models'
import { plainText } from '../../shared/utils/plainText'
import { copyLink, copyPostText, sharePost } from './actions'
import SendModal from './SendModal'

// The "More" menu of a post. Used by the feed card and the Snips rail.
export default function PostMenu({ post, placement = 'down', vertical = true, className }: { post: Post; placement?: 'down' | 'left'; vertical?: boolean; className?: string }) {
  const [sending, setSending] = useState(false)
  const navigate = useNavigate()
  return (
    <>
      <Menu label="More" placement={placement} vertical={vertical} className={className} sheet={placement === 'left'} items={[
        { label: 'Send in Relay', onSelect: () => setSending(true) },
        { label: 'Share…', onSelect: () => void sharePost(post.id) },
        { label: 'Copy link', onSelect: () => void copyLink(post.id) },
        ...(post.text ? [{ label: 'Copy text', onSelect: () => void copyPostText(plainText(post.text)) }] : []),
        { label: 'Open post', onSelect: () => navigate(`/post/${post.id}`) },
      ]} />
      {sending && <SendModal postId={post.id} onClose={() => setSending(false)} />}
    </>
  )
}
