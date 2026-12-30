// Where an invite link leads.
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { fetchInvite, joinCrew, type InvitePreview } from '../../shared/services/relayApi'
import { useRelay } from '../../shared/store/relayStore'
import { toast } from '../../shared/components/toast'
import './relay.css'
import './chat.css'

export default function JoinPage() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const [preview, setPreview] = useState<InvitePreview>()
  const [problem, setProblem] = useState('')
  const [joining, setJoining] = useState(false)
  useEffect(() => { void fetchInvite(code).then(setPreview, (e) => setProblem(e instanceof Error ? e.message : 'This invite link no longer works.')) }, [code])

  async function join() {
    setJoining(true)
    try {
      const id = preview!.joined ? preview!.id : await joinCrew(code)
      await useRelay.getState().refresh()
      navigate(`/relay/${id}`, { replace: true })
    } catch (e) {
      toast(e instanceof Error ? e.message : 'You cannot join this Crew.')
      setJoining(false)
    }
  }

  return (
    <div className="join-card">
      {preview ? (
        <>
          <span className="crew-photo">{preview.photo ? <img src={preview.photo} alt="" /> : <span>{preview.name.slice(0, 2).toUpperCase()}</span>}</span>
          <h1>{preview.name}</h1>
          <p className="muted">Crew · {preview.members} {preview.members === 1 ? 'member' : 'members'}</p>
          {preview.description && <p>{preview.description}</p>}
          <button type="button" className="button primary" disabled={joining} onClick={() => void join()}>{preview.joined ? 'Open Crew' : 'Join Crew'}</button>
        </>
      ) : <p className="muted">{problem || 'Loading…'}</p>}
      <Link className="link" to="/relay">Back to Relay</Link>
    </div>
  )
}
