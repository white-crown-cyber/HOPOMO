// The upper navigation (For You / Bonded / Following / Explore). The choice is kept in the address, so Back returns to it.
import { useSearchParams } from 'react-router-dom'

export const feeds = ['For You', 'Bonded', 'Following', 'Explore'] as const
export type Feed = (typeof feeds)[number]
const slug = (feed: Feed) => feed.toLowerCase().replace(' ', '-')

export function useFeed(): [Feed, (feed: Feed) => void] {
  const [params, setParams] = useSearchParams()
  const feed = feeds.find((f) => slug(f) === params.get('feed')) ?? 'For You'
  return [feed, (next) => setParams(next === 'For You' ? {} : { feed: slug(next) }, { replace: true })]
}
