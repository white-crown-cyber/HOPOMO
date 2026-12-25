import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { EmptyState } from '../../shared/components/States'
import { loadPost } from '../../shared/services/sync'
import { usePosts } from '../../shared/store/appStore'
import PostCard from './PostCard'

export default function PostPage() {
  const { postId } = useParams()
  const post = usePosts().find((p) => p.id === postId)
  const [checked, setChecked] = useState<string>()
  useEffect(() => {
    if (postId) void loadPost(postId).catch(() => {}).then(() => setChecked(postId))
  }, [postId])
  return (
    <div className="page">
      <h1>Post</h1>
      {post ? <PostCard post={post} showComments /> : checked !== postId ? <EmptyState title="Loading…">Getting this post.</EmptyState> : <EmptyState title="This post is not available">It may have been deleted.</EmptyState>}
    </div>
  )
}
