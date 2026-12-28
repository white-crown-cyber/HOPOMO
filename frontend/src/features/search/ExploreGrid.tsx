// Discovery grid: every post, filtered by category, most signed first. Used by Home > Explore and Search.
import { useEffect, useState } from 'react'
import { fetchPostsFeed } from '../../shared/services/postsApi'
import { absorbPosts } from '../../shared/services/sync'
import { EmptyState } from '../../shared/components/States'
import Tabs from '../../shared/components/Tabs'
import { usePosts, useUsers } from '../../shared/store/appStore'
import { plainText } from '../../shared/utils/plainText'
import PostGrid from '../posts/PostGrid'
import { Loading } from '../../shared/components/Loader'

const categories = ['All', 'Photos', 'Videos', 'Text'] as const
const kinds = { Photos: 'photo', Videos: 'video', Text: 'text' }

export default function ExploreGrid({ query = '' }: { query?: string }) {
  const [category, setCategory] = useState<(typeof categories)[number]>('All')
  const users = useUsers()
  const posts = usePosts()
  const q = query.trim().toLowerCase()
  // Opening this page directly must show posts too, not only what another screen already read.
  const [loaded, setLoaded] = useState<'no' | 'yes' | 'failed'>('no')
  useEffect(() => {
    fetchPostsFeed({ limit: 50 })
      .then((r) => { absorbPosts(r.posts); setLoaded('yes') })
      .catch(() => setLoaded('failed'))
  }, [])
  const matches = (...values: string[]) => values.some((v) => v.toLowerCase().includes(q))

  const results = posts
    .filter((p) => {
      const author = users.find((u) => u.id === p.authorId)
      return (category === 'All' || p.kind === kinds[category]) && (!q || matches(plainText(p.text), author?.name ?? '', author?.handle ?? ''))
    })
    .sort((a, b) => b.likes - a.likes)

  return (
    <>
      <Tabs label="Category" options={categories} value={category} onChange={setCategory} className="scroll" />
      <PostGrid posts={results} />
      {results.length === 0 && (
        loaded === 'no' ? <Loading />
          : loaded === 'failed' ? <EmptyState title="Couldn't load posts">Check your connection and try again.</EmptyState>
            : q ? <EmptyState title="No matching posts">Try a shorter word or a person's name.</EmptyState>
              : <EmptyState title="Nothing to explore yet">New posts will show up here.</EmptyState>
      )}
    </>
  )
}
