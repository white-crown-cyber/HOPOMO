// Home. Upper navigation: For You (everyone), Bonds (people who follow each other), Following, Explore (discovery grid).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import AppHeader from '../../app/layouts/AppHeader'
import Avatar from '../../shared/components/Avatar'
import { EmptyState } from '../../shared/components/States'
import Tabs from '../../shared/components/Tabs'
import { useScrollHide } from '../../shared/hooks/useScrollHide'
import { feeds, useFeed } from '../../shared/hooks/useFeed'
import { useApp, useCircle } from '../../shared/store/appStore'
import { useRemoteAuthors, toUser } from '../../shared/store/remoteAuthors'
import PostCard from '../posts/PostCard'
import ExploreGrid from '../search/ExploreGrid'
import FollowButton from '../profile/FollowButton'
import { fetchPostsFeed, toPost } from '../../shared/services/postsApi'
import './home.css'

export default function HomePage() {
  const [feed, setFeed] = useFeed()
  const hidden = useScrollHide()
  const circle = useCircle()
  const followed = useApp((s) => s.followed)
  const { users, trending } = useApp((s) => s.data!)
  const inCircle = new Set(circle.map((u) => u.id))
  const setAuthors = useRemoteAuthors((s) => s.setMany)

  const [posts, setPosts] = useState<ReturnType<typeof toPost>[]>([])
  const [cursor, setCursor] = useState<string | undefined>(undefined)
  const [hasMore, setHasMore] = useState(true)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadInitial = useCallback(async () => {
    setLoading(true)
    setError(null)
    setPosts([])
    setCursor(undefined)
    setHasMore(true)
    try {
      const r = await fetchPostsFeed({ destination: 'home', limit: 20 })
      setPosts(r.posts.map(toPost))
      setAuthors(r.posts.map((p) => toUser(p.author)))
      setCursor(r.nextCursor)
      setHasMore(!!r.nextCursor)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load feed')
    } finally {
      setLoading(false)
    }
  }, [setAuthors])

  useEffect(() => {
    if (feed === 'Explore') return
    void loadInitial()
  }, [feed, loadInitial])

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore || !cursor) return
    setLoadingMore(true)
    try {
      const r = await fetchPostsFeed({ destination: 'home', limit: 20, cursor })
      setPosts((prev) => {
        const ids = new Set(prev.map((p) => p.id))
        return [...prev, ...r.posts.map(toPost).filter((p) => !ids.has(p.id))]
      })
      setAuthors(r.posts.map((p) => toUser(p.author)))
      setCursor(r.nextCursor)
      setHasMore(!!r.nextCursor)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load more')
    } finally {
      setLoadingMore(false)
    }
  }, [cursor, hasMore, loadingMore, setAuthors])

  const sentinelRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (feed === 'Explore') return
    const el = sentinelRef.current
    if (!el) return
    const obs = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) void loadMore()
    })
    obs.observe(el)
    return () => obs.disconnect()
  }, [feed, loadMore])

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
              <li key={u.id}><Link to={`/signature/${u.id}`}><Avatar user={u} size={64} ring /><span>{u.name.split(' ')[0]}</span></Link></li>
            ))}
          </ul>
        )}
        <div className="feed" key={feed}>
          {feed === 'Explore' ? <ExploreGrid /> : (
            <>
              {loading && <p className="muted">Loading…</p>}
              {error && <EmptyState title="Couldn't load feed" action={<button className="button" onClick={() => void loadInitial()}>Retry</button>}>{error}</EmptyState>}
              {!loading && !error && visible.map((post) => <PostCard key={post.id} post={post} />)}
              {!loading && !error && visible.length === 0 && (
                <EmptyState title={feed === 'Bonds' ? 'No Bonds yet' : 'Nothing here yet'}
                  action={<Link className="button" to="/search">Find people</Link>}>
                  {feed === 'Bonds' ? 'Bonds are people who follow you back.' : 'Follow someone and their posts will show up here.'}
                </EmptyState>
              )}
              {loadingMore && <p className="muted">Loading more…</p>}
              <div ref={sentinelRef} />
            </>
          )}
        </div>
      </div>
      <aside className="rail" aria-label="Suggestions">
        <h2>People to follow</h2>
        <ul>
          {users.map((user) => (
            <li key={user.id} className="row">
              <Avatar user={user} size={36} />
              <Link className="grow" to={`/signature/${user.id}`}><strong>{user.name}</strong><span className="muted">@{user.handle}</span></Link>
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
