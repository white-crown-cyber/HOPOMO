// Home. Upper navigation: For You (everyone), Bonds (people who follow each other), Following, Explore (discovery grid).
import { Link } from 'react-router-dom'
import AppHeader from '../../app/layouts/AppHeader'
import Avatar from '../../shared/components/Avatar'
import { EmptyState } from '../../shared/components/States'
import Tabs from '../../shared/components/Tabs'
import { useScrollHide } from '../../shared/hooks/useScrollHide'
import { feeds, useFeed } from '../../shared/hooks/useFeed'
import { useApp, useCircle, usePosts } from '../../shared/store/appStore'
import PostCard from '../posts/PostCard'
import ExploreGrid from '../search/ExploreGrid'
import FollowButton from '../profile/FollowButton'
import './home.css'

export default function HomePage() {
  const [feed, setFeed] = useFeed()
  const hidden = useScrollHide()
  const circle = useCircle()
  const posts = usePosts()
  const followed = useApp((s) => s.followed)
  const { users, trending } = useApp((s) => s.data!)
  const inCircle = new Set(circle.map((u) => u.id))

  const visible =
    feed === 'Bonds' ? posts.filter((p) => inCircle.has(p.authorId))
    : feed === 'Following' ? posts.filter((p) => p.authorId === 'me' || followed.includes(p.authorId))
    : posts

  return (
    <div className="home">
      <div className="page">
        <h1 className="sr-only">Home</h1>
        <div className={hidden ? 'home-top hidden' : 'home-top'}>
          <AppHeader />
          <Tabs label="Feed" options={feeds} value={feed} onChange={setFeed} variant="pills" />
        </div>
        {feed === 'For You' && circle.length > 0 && (
          <ul className="circle-row" aria-label="Your Bonds">
            {circle.map((u) => (
              <li key={u.id}><Link to={`/profile/${u.id}`}><Avatar user={u} size={64} ring /><span>{u.name.split(' ')[0]}</span></Link></li>
            ))}
          </ul>
        )}
        <div className="feed" key={feed}>
          {feed === 'Explore' ? <ExploreGrid /> : visible.map((post) => <PostCard key={post.id} post={post} />)}
        </div>
        {feed !== 'Explore' && visible.length === 0 && (
          <EmptyState title={feed === 'Bonds' ? 'No Bonds yet' : 'Nothing here yet'}
            action={<Link className="button" to="/search">Find people</Link>}>
            {feed === 'Bonds' ? 'Bonds are people you follow who follow you back.' : 'Follow someone and their posts will show up here.'}
          </EmptyState>
        )}
      </div>
      <aside className="rail" aria-label="Suggestions">
        <h2>People to follow</h2>
        <ul>
          {users.map((user) => (
            <li key={user.id} className="row">
              <Avatar user={user} size={36} />
              <Link className="grow" to={`/profile/${user.id}`}><strong>{user.name}</strong><span className="muted">@{user.handle}</span></Link>
              <FollowButton userId={user.id} />
            </li>
          ))}
        </ul>
        <h2>Topics</h2>
        <div className="topics">{trending.map((t) => <Link key={t} to={`/search?q=${t}`}>#{t}</Link>)}</div>
      </aside>
    </div>
  )
}
