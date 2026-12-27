// "Name reposted", with their note. The server only names people you are Bonded with.
import { Link } from 'react-router-dom'
import { RepostIcon } from '../../shared/icons/icons'
import { useApp, useMe } from '../../shared/store/appStore'
import type { Post } from '../../shared/types/models'

export default function RepostLabel({ post }: { post: Post }) {
  const me = useMe().id
  const mine = useApp((s) => s.reposted.includes(post.id))
  const myNote = useApp((s) => s.repostNotes[post.id]) ?? post.myRepostNote ?? ''
  const others = (post.reposters ?? []).filter((r) => r.id !== me)
  const list = mine ? [{ id: me, name: 'You', note: myNote }, ...others] : others
  if (list.length === 0) return null
  const [first, ...rest] = list
  const noted = list.filter((r) => r.note).slice(0, 3)

  return (
    <div className="repost-label">
      <p>
        <RepostIcon size={16} />
        <Link to={first.id === me ? '/signature' : `/signature/${first.id}`}>{first.name}</Link>
        {rest.length > 0 && ` and ${rest.length} ${rest.length === 1 ? 'other' : 'others'}`} reposted
      </p>
      {noted.map((r) => <p key={r.id} className="repost-note"><strong>{r.name}:</strong> {r.note}</p>)}
    </div>
  )
}
