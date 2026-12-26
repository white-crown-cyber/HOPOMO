// Discovery grid: every post, filtered by category, most signed first. Used by Home > Explore and Search.
import { useState } from 'react'
import { EmptyState } from '../../shared/components/States'
import Tabs from '../../shared/components/Tabs'
import { usePosts, useUsers } from '../../shared/store/appStore'
import { plainText } from '../../shared/utils/plainText'
import PostGrid from '../posts/PostGrid'

const categories = ['All', 'Photos', 'Videos', 'Text'] as const
const kinds = { Photos: 'photo', Videos: 'video', Text: 'text' }

export default function ExploreGrid({ query = '' }: { query?: string }) {
  const [category, setCategory] = useState<(typeof categories)[number]>('All')
  const users = useUsers()
  const posts = usePosts()
  const q = query.trim().toLowerCase()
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
      {results.length === 0 && <EmptyState title="No matches">Try a shorter word or a person's name.</EmptyState>}
    </>
  )
}
