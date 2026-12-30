// One post in the feed. Used by Home, Signature and the single post page.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import Avatar from '../../shared/components/Avatar'
import VerifiedBadge from '../../shared/components/VerifiedBadge'
import { sendView } from '../../shared/services/postsApi'
import Photos from './Photos'
import { Video } from '../../shared/components/Media'
import { GlobeIcon } from '../../shared/icons/icons'
import { Lock, Users } from 'lucide-react'
import { useCircle, useMe } from '../../shared/store/appStore'
import { useRemoteAuthors } from '../../shared/store/remoteAuthors'
import type { Post } from '../../shared/types/models'
import { formatCount, timeAgoLong } from '../../shared/utils/format'
import Comments from './Comments'
import CommentsSheet from './CommentsSheet'
import PostActions from './PostActions'
import RepostLabel from './RepostLabel'
import SignToLike from './SignToLike'
import FollowButton from '../profile/FollowButton'
import PostText from './PostText'
import { plainText } from '../../shared/utils/plainText'
import PostMenu from './PostMenu'
import RichPostText, { hashtagParts } from '../create/RichPostText'
import '../profile/profile.css'
import './posts.css'

// showComments (post page): comments are listed under the post. Elsewhere they open in a bottom sheet.
export default function PostCard({ post, showComments = false }: { post: Post; showComments?: boolean }) {
  const me = useMe()
  const remote = useRemoteAuthors((s) => s.byId[post.authorId])
  const author = post.authorId === me.id ? me : remote ?? { id: post.authorId, name: post.authorId, handle: post.authorId, bio: '', followers: 0, following: 0, followsMe: false, joinedAt: Date.now() }
  const inCircle = useCircle().some((u) => u.id === author.id)
  const [open, setOpen] = useState(showComments)
  const own = author.id === me.id
  const to = own ? '/signature' : `/signature/${author.id}`

  return (
    <article className="post" aria-label={`Post by ${author.name}`}>
      <RepostLabel post={post} />
      <header className="row">
        <Link to={to}><Avatar user={author} size={44} ring={inCircle} /></Link>
        <Link to={to} className="grow">
          <strong>{author.name}{author.verified && <VerifiedBadge />}{author.isPrivate && <Lock size={13} className="inline-icon private-mark" aria-label="Private Signature" />}</strong>
          <span className="muted">{timeAgoLong(post.createdAt)} · {post.visibility === 'private' ? <Lock size={13} className="inline-icon" aria-label="Only me" />
            : post.visibility === 'followers' ? <Users size={13} className="inline-icon" aria-label="Bonded" />
              : <GlobeIcon size={13} className="inline-icon" />}</span>
        </Link>
        {!own && <FollowButton userId={author.id} chip />}
        <PostMenu post={post} />
      </header>
      {post.text && (post.kind === 'text'
        ? <PostText length={plainText(post.text).length} lines={plainText(post.text).split('\n').length}>{(fold) => <div className={fold}><RichPostText text={post.text} large /></div>}</PostText>
        : <PostText length={post.text.length} lines={post.text.split('\n').length}>{(fold) => <p className={`post-text ${fold}`}>{hashtagParts(post.text)}</p>}</PostText>)}
      {post.kind === 'photo' && <SignToLike postId={post.id}><Photos photos={[post.media ?? '', ...(post.more ?? [])]} alt={post.text || `Photo by ${author.name}`} /></SignToLike>}
      {post.kind === 'video' && <Video src={post.media} poster={post.poster} label={post.text || `Video by ${author.name}`} autoplay onWatch={() => sendView(post.id)} />}
      {post.kind === 'video' && !!post.views && <p className="views">{formatCount(post.views)} {post.views === 1 ? 'view' : 'views'}</p>}
      <PostActions post={post} commentsOpen={open} onComments={() => setOpen(!open)} />
      {open && (showComments ? <Comments post={post} /> : <CommentsSheet post={post} onClose={() => setOpen(false)} />)}
    </article>
  )
}
