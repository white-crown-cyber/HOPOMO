import { useParams } from 'react-router-dom'
import { EmptyState } from '../../shared/components/States'
import { usePosts } from '../../shared/store/appStore'
import PostCard from './PostCard'

export default function PostPage() {
  const { postId } = useParams()
  const post = usePosts().find((p) => p.id === postId)
  return (
    <div className="page">
      <h1>Post</h1>
      {post ? <PostCard post={post} showComments /> : <EmptyState title="This post is not available">Posts made in another browser exist only there.</EmptyState>}
    </div>
  )
}
