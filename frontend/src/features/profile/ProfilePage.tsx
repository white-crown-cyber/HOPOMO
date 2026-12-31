import FullImage from '../../shared/components/FullImage'
import NewStory from '../stories/NewStory'
import { useStories } from '../../shared/store/storyStore'
import { Lock } from 'lucide-react'
// A person's Signature page. Without :userId it is your own. Route is now /signature.
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Ban, Calendar, Flag, Link as LinkIcon, MapPin, MessageCircle, Pencil } from 'lucide-react'
import Avatar from '../../shared/components/Avatar'
import VerifiedBadge from '../../shared/components/VerifiedBadge'
import Menu from '../../shared/components/Menu'
import { EmptyState } from '../../shared/components/States'
import Tabs from '../../shared/components/Tabs'
import { toast } from '../../shared/components/toast'
import { usePulse } from '../../shared/hooks/usePulse'
import { BellIcon, EyeIcon, SettingsIcon, ShareIcon } from '../../shared/icons/icons'
import { repository } from '../../shared/services/repository'
import { linkParts } from '../../shared/components/Links'
import { useApp, useCircle, useConversations, useMe, useNotifications, usePosts, useUsers } from '../../shared/store/appStore'
import { loadPerson, loadUserPosts } from '../../shared/services/sync'
import { formatCount, monthYear } from '../../shared/utils/format'
import { copyText } from '../../shared/utils/clipboard'
import PostGrid from '../posts/PostGrid'
import FollowButton from './FollowButton'
import VisitsModal from './VisitsModal'
import FollowListModal from './FollowListModal'
import { useAuth } from '../../shared/store/authStore'
import ReportModal from '../safety/ReportModal'
import BlockModal from '../safety/BlockModal'
import { unblock } from '../safety/block'
import './profile.css'
import { Loading } from '../../shared/components/Loader'

const ownTabs = ['Posts', 'Snips', 'Reposts', 'Liked', 'Saved', 'Private'] as const
const otherTabs = ['Posts', 'Snips'] as const
type Tab = (typeof ownTabs)[number]

// Inside every tab except Snips (which holds only videos).
const filters = ['All', 'Photo', 'Video', 'Text'] as const
type Filter = (typeof filters)[number]

export default function ProfilePage() {
  const { userId } = useParams()
  const { status } = useApp()
  const me = useMe()
  const users = useUsers()

  const targetId = userId ?? me.id
  const user = users.find((u) => u.id === targetId)

  // Read the latest numbers and posts from the server.
  const [checked, setChecked] = useState<string>()
  useEffect(() => {
    if (status !== 'ready') return
    const person = targetId === me.id ? useApp.getState().refreshActivity() : loadPerson(targetId)
    void Promise.allSettled([person, loadUserPosts(targetId)]).then(() => setChecked(targetId))
  }, [targetId, me.id, status])

  if (status === 'loading') return null // AppLayout handles Skeleton
  if (!user && checked !== targetId) return <Loading>Getting this Signature.</Loading>
  if (!user) return <EmptyState title="Signature not found" />

  return <View key={user.id} userId={user.id} own={user.id === me.id} />
}

function View({ userId, own }: { userId: string; own: boolean }) {
  const user = useUsers().find((u) => u.id === userId)!
  const posts = usePosts()
  const { saved, liked, reposted } = useApp()
  const following = useApp((s) => s.followed.includes(userId))
  const visitors = useApp((s) => s.data!.visitors)
  const visits = visitors.length
  // The newest visitor's picture shows on the button until you open the list.
  const seenVisit = useApp((s) => s.seenVisitAt)
  const newVisit = visitors.find((v) => v.at > seenVisit)
  const newVisitor = useUsers().find((u) => u.id === newVisit?.userId)
  const unreadCount = useNotifications().filter((n) => !n.read).length
  const waiting = useApp((s) => s.requests.length)
  const locked = !own && !!user.isPrivate && !following
  const iAmPrivate = useApp((s) => s.isPrivate)
  const [face, setFace] = useState(false)
  const hasStory = useStories((s) => s.groups.some((g) => g.person.id === userId))
  const inBonds = useCircle().some((u) => u.id === userId)
  const chat = useConversations().find((c) => c.userId === userId)
  const startChat = useApp((s) => s.startChat)
  const navigate = useNavigate()

  const [tab, setTab] = useState<Tab>('Posts')
  const [filter, setFilter] = useState<Filter>('All')
  const [safety, setSafety] = useState<'report' | 'block'>()
  const signedIn = useAuth((s) => !!s.user)
  const blocked = !own && !!user.blockedByMe
  const [showVisits, setShowVisits] = useState(false)
  const [followList, setFollowList] = useState<'followers' | 'following'>()
  const [turns, setTurns] = useState(0)
  const [bellOn, ringBell] = usePulse(450)
  const [shareOn, pulseShare] = usePulse(350)

  // BACKEND: this is where the server learns that I looked at this profile.
  useEffect(() => {
    if (!own) void repository.recordVisit(userId)
  }, [own, userId])

  const authored = posts.filter((p) => p.authorId === userId)

  // Posts set to Only me live in their own tab.
  const listed = authored.filter((p) => p.visibility !== 'private')

  // Snips have their own tab, so Posts leaves them out.
  const inTab =
    tab === 'Snips' ? listed.filter((p) => p.destination === 'snips')
    : tab === 'Private' ? authored.filter((p) => p.visibility === 'private')
    : tab === 'Liked' ? posts.filter((p) => liked.includes(p.id))
    : tab === 'Reposts' ? posts.filter((p) => reposted.includes(p.id))
    : tab === 'Saved' ? posts.filter((p) => saved.includes(p.id))
    : listed.filter((p) => p.destination !== 'snips')

  const filtering = tab !== 'Snips' && filter !== 'All'
  const shown = filtering ? inTab.filter((p) => p.kind === filter.toLowerCase()) : inTab

  const bio = user.bio.startsWith('Write a short bio') ? '' : user.bio

  // Likes the person has received: the likes on their posts.
  const likesReceived = authored.reduce(
    (sum, p) => sum + p.likes + (liked.includes(p.id) ? 1 : 0),
    0
  )

  const emptyText: Record<Tab, string> = {
    Posts: 'No posts yet',
    Snips: 'No Snips yet',
    Liked: 'No liked posts yet',
    Reposts: 'No reposts yet',
    Saved: 'Nothing saved yet',
    Private: 'Nothing private yet',
  }

  const emptyHint: Partial<Record<Tab, string>> = {
    Liked: 'Posts you like show up here. Only you can see this tab.',
    Reposts: 'Posts you repost show up here.',
    Saved: 'Bookmark a post to keep it here. Only you can see this tab.',
    Private: 'Posts set to "Only me" are kept here.',
  }

  async function shareProfile() {
    pulseShare()

    const url = `${location.origin}/signature/${userId}`

    if (navigator.share) {
      try {
        await navigator.share({ title: user.name, url })
      } catch {
        /* cancelled */
      }
      return
    }

    toast((await copyText(url)) ? 'Link copied' : 'Could not copy the link')
  }

  async function lift() {
    try {
      await unblock(userId)
      toast(`You unblocked ${user.name}`)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not unblock.')
    }
  }

  const message = () => navigate(`/relay/${chat?.id ?? startChat(userId)}`)

  return (
    <div className="page profile-page">

      {/* Container 1: Banner */}
      <div className="banner">
        <Banner src={user.banner} />

        <div className="profile-top">
          {!own && (
            <button
              className="icon-button"
              aria-label="Back"
              onClick={() => navigate(-1)}
            >
              <ArrowLeft size={22} />
            </button>
          )}

          <span className="grow" />

          {own ? (
            <>
              <button
                className="pill"
                onClick={() => setShowVisits(true)}
                aria-label="Signature Visits"
              >
                {own && newVisitor ? <span className="face"><Avatar user={newVisitor} size={22} /></span> : <EyeIcon size={18} />}
                {visits}
              </button>

              <Link
                className="icon-button bell"
                to="/signature/activity"
                aria-label={
                  unreadCount
                    ? 'Activity Center, new activity'
                    : 'Activity Center'
                }
                onPointerDown={ringBell}
              >
                <BellIcon size={24} fresh={bellOn} />
                {(unreadCount > 0 || waiting > 0) && <span className="notif-dot" />}
              </Link>

              <Link
                className="icon-button"
                to="/signature/settings"
                aria-label="Settings"
                onPointerDown={() => setTurns(turns + 1)}
              >
                <SettingsIcon size={24} turns={turns} />
              </Link>
            </>
          ) : (
            <Menu
              label="More"
              items={[
                {
                  label: 'Copy link',
                  icon: LinkIcon,
                  onSelect: () =>
                    void copyText(`${location.origin}/signature/${userId}`).then(
                      (ok) =>
                        toast(ok ? 'Link copied' : 'Could not copy the link')
                    ),
                },
                ...(blocked ? [] : [{
                  label: 'Send a message',
                  icon: MessageCircle,
                  onSelect: message,
                }]),
                ...(signedIn ? [
                  { label: 'Report Signature', icon: Flag, onSelect: () => setSafety('report') },
                  blocked
                    ? { label: 'Unblock', icon: Ban, onSelect: () => void lift() }
                    : { label: 'Block', icon: Ban, danger: true, onSelect: () => setSafety('block') },
                ] : []),
              ]}
            />
          )}
        </div>
      </div>

      {/* Container 2: Signature information card */}
      {/* CHANGE (a): Conditional has-bio class */}
      <section
        className={bio || own ? 'sig-card has-bio' : 'sig-card'}
        aria-label="About"
      >
        {/* The owner's line design: sets of parallel strokes behind the words. */}
        <svg className="sig-lines" viewBox="0 0 343 240" preserveAspectRatio="none" aria-hidden="true">
          {[
            'M178 108 278 4', 'M194 112 290 12', 'M213 112 298 24', // rising, top corner
            'M70 -4 343 150', 'M96 -4 343 135', 'M126 -4 343 119', // falling to the right edge
            'M343 150 130 244', 'M343 164 165 244', 'M343 179 202 244', // back from the edge
            'M222 164 343 222', 'M212 176 343 238', 'M206 190 318 244', // crossing, low corner
          ].map((d, i) => <path key={d} d={d} className={`l${i % 3}`} style={{ animationDelay: `${i * 45}ms` }} />)}
        </svg>
        <div className="sig-avatar">
          <span onClickCapture={(e) => { if (!hasStory && user.avatar) { e.preventDefault(); e.stopPropagation(); setFace(true) } }}>
            <Avatar user={user} size={96} />
          </span>
          {face && user.avatar && <FullImage src={user.avatar} alt={`Signature Picture of ${user.name}`} onClose={() => setFace(false)} />}
          {own && <NewStory />}

          {own && (
            <Link
              className="sig-edit"
              to="/signature/edit"
              aria-label="Edit Signature"
              title="Edit Signature"
            >
              <Pencil size={14} aria-hidden="true" />
            </Link>
          )}
        </div>

        <button
          className="sig-share"
          aria-label="Share Signature"
          onClick={() => void shareProfile()}
        >
          <ShareIcon size={20} fresh={shareOn} />
        </button>

        {/* CHANGE (b): sig-text contains only name and handle */}
        <div className="sig-text">
          <h2>{user.name}{user.verified && <VerifiedBadge size={24} />}{(own ? iAmPrivate : user.isPrivate) && <Lock size={18} className="private-mark" aria-label="Private Signature" />}</h2>

          <p className="handle">
            @{user.handle}
          </p>
          {inBonds && <p className="bonded"><span className="chip">Bonded</span></p>}
        </div>

        {/* Bio moved outside sig-text */}
        {bio ? (
          <p className="bio-text">{linkParts(bio)}</p>
        ) : own ? (
          <Link className="link bio-add" to="/signature/edit">
            Add a bio
          </Link>
        ) : null}

        <dl className="sig-stats">
          <div className="stat-tap" onClick={() => !locked && setFollowList('following')}>
            <dt>Following</dt>
            <dd><button type="button">{formatCount(user.following)}</button></dd>
          </div>

          <div className="stat-tap" onClick={() => !locked && setFollowList('followers')}>
            <dt>Followers</dt>
            <dd>
              <button type="button">{formatCount(user.followers + (!own && following ? 1 : 0))}</button>
            </dd>
          </div>

          <div>
            <dt>Likes</dt>
            <dd>{formatCount(likesReceived)}</dd>
          </div>
        </dl>

        <p className="meta-line">
          {user.location && (
            <span>
              <MapPin size={14} aria-hidden="true" />
              {user.location}
            </span>
          )}

          <span>
            <Calendar size={14} aria-hidden="true" />
            Joined {monthYear(user.joinedAt)}
          </span>
        </p>

        {blocked && (
          <div className="sig-actions">
            <button className="button grow" onClick={() => void lift()}>Unblock</button>
          </div>
        )}
        {!own && !blocked && (
          <div className="sig-actions">
            <FollowButton userId={userId} className="grow" />

            <button className="button grow" onClick={message}>
              Message
            </button>
          </div>
        )}
      </section>

      {blocked ? (
        <EmptyState title="You blocked this Signature">Unblock to see their posts.</EmptyState>
      ) : locked ? (
        <EmptyState title="This Signature is private">Send a follow request. You will see their posts after they accept.</EmptyState>
      ) : (
        <>
          <Tabs
            label="Content"
            options={own ? ownTabs : otherTabs}
            value={tab}
            onChange={(next) => { setTab(next); setFilter('All') }}
            className="profile-tabs"
          />

          {tab !== 'Snips' && (
            <Tabs label="Show" options={filters} value={filter} onChange={setFilter} variant="pills" className="profile-filters" />
          )}

          <PostGrid posts={shown} columns={3} ratio="4 / 5" />

          {shown.length === 0 && (
            <EmptyState
              title={filtering ? `No ${filter.toLowerCase()} posts here` : emptyText[tab]}
              action={
                own && tab === 'Posts' && !filtering ? (
                  <Link className="button primary" to="/create/photo">
                    Create a post
                  </Link>
                ) : undefined
              }
            >
              {filtering ? undefined : emptyHint[tab]}
            </EmptyState>
          )}
        </>
      )}

      {followList && (
        <FollowListModal userId={userId} kind={followList} onClose={() => setFollowList(undefined)} />
      )}

      {safety === 'report' && <ReportModal type="user" targetId={userId} onClose={() => setSafety(undefined)} />}
      {safety === 'block' && <BlockModal userId={userId} name={user.name} onClose={() => setSafety(undefined)} />}

      {showVisits && (
        <VisitsModal onClose={() => setShowVisits(false)} />
      )}
    </div>
  )
}

// The banner picture.
// Without one (or if it fails to load), a quiet purple tint is shown.
function Banner({ src }: { src?: string }) {
  const [failed, setFailed] = useState<string>()
  const [open, setOpen] = useState(false)

  return (
    <>
      {src && failed !== src ? (
        <>
          <button type="button" className="banner-view" aria-label="View banner" onClick={() => setOpen(true)}>
          <img
            className="banner-img"
            src={src}
            alt=""
            onError={() => setFailed(src)}
          />
          </button>
          {open && <FullImage src={src} alt="Banner" onClose={() => setOpen(false)} />}
        </>
      ) : (
        <div className="banner-empty" />
      )}
    </>
  )
}