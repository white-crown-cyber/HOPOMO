// Everything about a Crew: photo, name, members, roles, settings and the invite link.
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Crown, Link2, LogOut, RefreshCw, Shield, ShieldOff, Trash2, UserMinus, UserPlus, UserRound } from 'lucide-react'
import { PeoplePicker, PhotoButton } from './crewForms'
import BottomSheet from '../../shared/components/BottomSheet'
import Modal from '../../shared/components/Modal'
import Avatar from '../../shared/components/Avatar'
import Menu from '../../shared/components/Menu'
import { toast } from '../../shared/components/toast'
import { useMe } from '../../shared/store/appStore'
import { useRelay } from '../../shared/store/relayStore'
import { toUser } from '../../shared/store/remoteAuthors'
import { addCrewMembers, changeMember, closeCrew, fetchCrew, leaveCrew, resetInvite, updateCrew, type CrewInfo, type CrewMember } from '../../shared/services/relayApi'
import type { Conversation } from '../../shared/types/models'

export default function CrewInfoSheet({ chat, onClose }: { chat: Conversation; onClose: () => void }) {
  const [info, setInfo] = useState<CrewInfo>()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [adding, setAdding] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [confirm, setConfirm] = useState<'leave' | 'close'>()
  const me = useMe().id
  const navigate = useNavigate()
  const id = chat.userId

  const load = useCallback(() => fetchCrew(id).then((next) => { setInfo(next); setName(next.name); setDescription(next.description) }, () => { toast('Could not load this Crew.'); onClose() }), [id])
  useEffect(() => { void load() }, [load, chat.crew?.members])

  async function run(request: () => Promise<unknown>) {
    try {
      await request()
      await load()
      await useRelay.getState().refresh()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'That could not be done.')
    }
  }

  async function exit(kind: 'leave' | 'close') {
    try {
      await (kind === 'leave' ? leaveCrew(id) : closeCrew(id))
      navigate('/relay')
      await useRelay.getState().refresh()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'That could not be done.')
    }
  }

  const link = info?.inviteCode ? `${location.origin}/relay/join/${info.inviteCode}` : ''
  const admin = !!info && info.role !== 'member'

  function memberItems(p: CrewMember) {
    const items = [{ label: 'View Signature', icon: UserRound, onSelect: () => navigate(`/signature/${p.id}`), danger: false }]
    if (!info || !admin || p.role === 'owner') return items
    if (p.role === 'member') items.push({ label: 'Make admin', icon: Shield, onSelect: () => void run(() => changeMember(id, p.id, { role: 'admin' })), danger: false })
    if (info.role === 'owner') {
      if (p.role === 'admin') items.push({ label: 'Remove as admin', icon: ShieldOff, onSelect: () => void run(() => changeMember(id, p.id, { role: 'member' })), danger: false })
      items.push({ label: 'Make owner', icon: Crown, onSelect: () => void run(() => changeMember(id, p.id, { role: 'owner' })), danger: false })
    }
    if (info.role === 'owner' || p.role === 'member') items.push({ label: 'Remove from Crew', icon: UserMinus, danger: true, onSelect: () => void run(() => changeMember(id, p.id, { remove: true })) })
    return items
  }

  const setting = (label: string, key: 'whoSends' | 'whoEdits' | 'whoAdds') => (
    <label className="setting-row">{label}
      <select value={info![key]} onChange={(e) => void run(() => updateCrew(id, { [key]: e.target.value }))}>
        <option value="all">Everyone</option>
        <option value="admins">Only admins</option>
      </select>
    </label>
  )

  return (
    <>
      <BottomSheet title="Crew info" size="full" onClose={onClose}>
        {!info ? <p className="muted pad">Loading…</p> : (
          <div className="crew-info">
            <div className="crew-hero">
              {info.canEdit
                ? <PhotoButton url={info.photo} name={info.name} onUrl={(photo) => void run(() => updateCrew(id, { photo }))} />
                : <span className="crew-photo">{info.photo ? <img src={info.photo} alt="" /> : <span>{info.name.slice(0, 2).toUpperCase()}</span>}</span>}
              <h3>{info.name}</h3>
              <p className="muted">{info.members.length} {info.members.length === 1 ? 'member' : 'members'} · created {new Date(info.createdAt).toLocaleDateString()}</p>
              {!info.canEdit && info.description && <p>{info.description}</p>}
            </div>

            {info.canEdit && (
              <form className="crew-form card-block" onSubmit={(e) => { e.preventDefault(); void run(() => updateCrew(id, { name, description })) }}>
                <label>Name<input className="input" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} /></label>
                <label>Description<input className="input" value={description} maxLength={300} onChange={(e) => setDescription(e.target.value)} /></label>
                {(name !== info.name || description !== info.description) && <button className="button primary" disabled={!name.trim()}>Save</button>}
              </form>
            )}

            {link && (
              <div className="card-block">
                <h3 className="section-label">Invite link</h3>
                <p className="invite-link">{link}</p>
                <div className="row">
                  <button type="button" className="button primary grow" onClick={() => void navigator.clipboard.writeText(link).then(() => toast('Link copied.'), () => toast('Could not copy.'))}><Link2 size={16} /> Copy link</button>
                  {admin && <button type="button" className="button" onClick={() => void run(() => resetInvite(id)).then(() => toast('The old link no longer works.'))}><RefreshCw size={16} /> New link</button>}
                </div>
              </div>
            )}

            {admin && (
              <div className="card-block">
                <h3 className="section-label">Permissions</h3>
                {setting('Who can send messages', 'whoSends')}
                {setting('Who can edit info and pin', 'whoEdits')}
                {setting('Who can add members', 'whoAdds')}
              </div>
            )}

            <div className="card-block">
              <h3 className="section-label">Members</h3>
              {info.canAdd && <button type="button" className="add-row" onClick={() => { setPicked([]); setAdding(true) }}><span><UserPlus size={20} /></span>Add members</button>}
              <ul className="list">
                {info.members.map((p) => (
                  <li key={p.id} className="pick-row">
                    <Avatar user={toUser(p)} size={40} story="off" />
                    <span className="grow"><strong>{p.id === me ? 'You' : p.displayName}</strong><small>@{p.username}</small></span>
                    {p.role !== 'member' && <span className={`role role-${p.role}`}>{p.role === 'owner' ? 'Owner' : 'Admin'}</span>}
                    {p.id !== me && <Menu label={`Options for ${p.displayName}`} items={memberItems(p)} />}
                  </li>
                ))}
              </ul>
            </div>

            <div className="card-block">
              <button type="button" className="sheet-item menu-item danger" onClick={() => setConfirm('leave')}><LogOut size={18} />Leave Crew</button>
              {info.role === 'owner' && <button type="button" className="sheet-item menu-item danger" onClick={() => setConfirm('close')}><Trash2 size={18} />Delete Crew for everyone</button>}
            </div>
          </div>
        )}
      </BottomSheet>

      {adding && info && (
        <Modal title="Add members" onClose={() => setAdding(false)}>
          <PeoplePicker picked={picked} onChange={setPicked} exclude={info.members.map((p) => p.id)} />
          <button type="button" className="button primary" disabled={!picked.length} onClick={() => { setAdding(false); void run(() => addCrewMembers(id, picked)) }}>Add {picked.length || ''}</button>
        </Modal>
      )}
      {confirm && (
        <Modal title={confirm === 'leave' ? 'Leave this Crew?' : 'Delete this Crew?'} size="sm" onClose={() => setConfirm(undefined)}>
          <p className="muted">{confirm === 'leave' ? 'You will no longer get its messages.' : 'All members and messages will be removed. This cannot be undone.'}</p>
          <div className="row">
            <button type="button" className="button grow" onClick={() => setConfirm(undefined)}>Cancel</button>
            <button type="button" className="button primary grow" onClick={() => void exit(confirm)}>{confirm === 'leave' ? 'Leave' : 'Delete'}</button>
          </div>
        </Modal>
      )}
    </>
  )
}
