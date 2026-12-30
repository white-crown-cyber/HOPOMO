// Moderation, for admin accounts only (the server refuses everyone else). Reached from Settings.
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import Modal from '../../shared/components/Modal'
import Tabs from '../../shared/components/Tabs'
import { Loading } from '../../shared/components/Loader'
import { EmptyState } from '../../shared/components/States'
import { toast } from '../../shared/components/toast'
import { plainText } from '../../shared/utils/plainText'
import { timeAgoLong } from '../../shared/utils/format'
import { act, fetchLog, fetchReports, type Action, type Entry, type Report } from './adminApi'
import './admin.css'

const tabs = ['Open', 'Done', 'History'] as const
const done: Record<Action, string> = { remove: 'Removed.', restore: 'Restored.', suspend: 'Account suspended.', unsuspend: 'Account restored.', dismiss: 'Report dismissed.' }
const kinds: Record<Report['type'], string> = { post: 'Post', user: 'Signature', comment: 'Comment', story: 'Story', message: 'Message', crew: 'Crew' }
const actionNames: Record<string, string> = { remove: 'Removed content', restore: 'Restored content', suspend: 'Suspended an account', unsuspend: 'Restored an account', dismiss: 'Dismissed a report' }
const said = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Please try again.')

export default function AdminPage() {
  const [tab, setTab] = useState<(typeof tabs)[number]>('Open')
  const [reports, setReports] = useState<Report[]>()
  const [entries, setEntries] = useState<Entry[]>()
  const [asking, setAsking] = useState<{ report: Report; action: 'remove' | 'suspend' }>()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  const load = useCallback(async (which: typeof tab, live: () => boolean = () => true) => {
    setReports(undefined); setEntries(undefined); setError('')
    try {
      if (which === 'History') { const list = await fetchLog(); if (live()) setEntries(list) }
      else { const list = await fetchReports(which === 'Done'); if (live()) setReports(list) }
    } catch (e) {
      if (live()) setError(said(e))
    }
  }, [])

  useEffect(() => {
    let current = true
    void load(tab, () => current)
    return () => { current = false }
  }, [tab, load])

  async function run(report: Report, action: Action, reason = '') {
    setBusy(true)
    try {
      await act(report.id, action, reason)
      toast(done[action])
      setAsking(undefined); setNote('')
      await load(tab)
    } catch (e) {
      toast(said(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <div className="title-row">
        <button className="icon-button" aria-label="Back" onClick={() => navigate(-1)}><ArrowLeft size={22} /></button>
        <h1 className="grow">Moderation</h1>
      </div>
      <Tabs label="Moderation" options={tabs} value={tab} variant="pills" onChange={setTab} />
      {error && <EmptyState title="This could not be loaded" action={<button className="button" onClick={() => void load(tab)}>Try again</button>}>{error}</EmptyState>}
      {!error && !(tab === 'History' ? entries : reports) && <Loading />}
      {reports?.length === 0 && <EmptyState title={tab === 'Open' ? 'No open reports' : 'Nothing yet'} />}
      {entries?.length === 0 && <EmptyState title="Nothing yet" />}

      <ul className="admin-list">
        {reports?.map((r) => (
          <li key={r.id}>
            <p><strong>{kinds[r.type]}</strong> · {r.about ? `@${r.about.username}` : 'already deleted'}{r.about?.suspended && ' · suspended'}{r.post?.removed && ' · removed'}</p>
            <p>{r.reason}</p>
            <p className="muted">Reported by @{r.reporter?.username ?? '?'} · {timeAgoLong(r.createdAt)}</p>
            {r.post && (
              <blockquote>
                {r.post.text && <p>{plainText(r.post.text)}</p>}
                {r.post.kind === 'photo' && <img src={r.post.mediaUrl} alt="Reported photo" loading="lazy" />}
                {r.post.kind === 'video' && <video src={r.post.mediaUrl} poster={r.post.posterUrl} controls preload="none" />}
              </blockquote>
            )}
            {r.copy && (
              <blockquote>
                <p className="admin-snapshot">{plainText(r.copy)}</p>
                {r.type === 'story' && r.exists && <a className="link" href={r.copy.slice(r.copy.indexOf('http'))} target="_blank" rel="noreferrer">Open the story</a>}
              </blockquote>
            )}
            <div className="admin-actions">
              {r.type !== 'post' && r.type !== 'user' && r.exists && <button className="button danger" disabled={busy} onClick={() => setAsking({ report: r, action: 'remove' })}>Remove {kinds[r.type].toLowerCase()}</button>}
              {r.post && (r.post.removed
                ? <button className="button" disabled={busy} onClick={() => void run(r, 'restore')}>Restore post</button>
                : <button className="button danger" disabled={busy} onClick={() => setAsking({ report: r, action: 'remove' })}>Remove post</button>)}
              {r.about && !r.about.admin && (r.about.suspended
                ? <button className="button" disabled={busy} onClick={() => void run(r, 'unsuspend')}>Restore account</button>
                : <button className="button danger" disabled={busy} onClick={() => setAsking({ report: r, action: 'suspend' })}>Suspend account</button>)}
              {tab === 'Open' && <button className="button" disabled={busy} onClick={() => void run(r, 'dismiss')}>Dismiss</button>}
            </div>
          </li>
        ))}
        {entries?.map((e) => (
          <li key={e.id}>
            <p><strong>{actionNames[e.action] ?? e.action}</strong></p>
            {e.note && <p>{e.note}</p>}
            {e.snapshot && <p className="muted admin-snapshot">{plainText(e.snapshot)}</p>}
            <p className="muted">@{e.admin} · {timeAgoLong(e.createdAt)}</p>
          </li>
        ))}
      </ul>

      {asking && (
        <Modal title={asking.action === 'remove' ? `Remove this ${kinds[asking.report.type].toLowerCase()}` : 'Suspend this account'} onClose={() => { setAsking(undefined); setNote('') }}>
          <p className="muted">{asking.action === 'remove' ? (asking.report.type === 'post' ? 'Nobody will see it. You can restore it later.' : 'It is deleted for everyone and cannot be restored.') : 'They are signed out and hidden. You can restore the account later.'}</p>
          <textarea className="input admin-note" aria-label="Reason" placeholder="Reason" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="button danger" disabled={!note.trim() || busy} onClick={() => void run(asking.report, asking.action, note.trim())}>{asking.action === 'remove' ? 'Remove' : 'Suspend account'}</button>
        </Modal>
      )}
    </div>
  )
}
