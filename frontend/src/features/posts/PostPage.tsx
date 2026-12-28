import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { EmptyState } from '../../shared/components/States'
import { loadPost } from '../../shared/services/sync'
import { usePosts } from '../../shared/store/appStore'
import PostCard from './PostCard'
import { Loading } from '../../shared/components/Loader'

export default function PostPage() {
  const { postId } = useParams()
  const post = usePosts().find((p) => p.id === postId)
  const [checked, setChecked] = useState<string>()
  const navigate = useNavigate()
  // Opened from a link there is nothing to go back to, so go Home.
  const direct = useLocation().key === 'default'
  useEffect(() => {
    if (postId) void loadPost(postId).catch(() => {}).then(() => setChecked(postId))
  }, [postId])
  return (
    <div className="page">
      <div className="title-row">
        <button className="icon-button" aria-label="Back" onClick={() => (direct ? navigate('/', { replace: true }) : navigate(-1))}><ArrowLeft size={22} /></button>
        <h1 className="grow">Post</h1>
      </div>
      {post ? <PostCard post={post} showComments /> : checked !== postId ? <Loading>Getting this post.</Loading> : <EmptyState title="This post is not available">It may have been deleted.</EmptyState>}
    </div>
  )
}
