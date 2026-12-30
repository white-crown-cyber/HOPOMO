// Choosing people and making a new Crew.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Camera } from 'lucide-react'
import BottomSheet from '../../shared/components/BottomSheet'
import Avatar from '../../shared/components/Avatar'
import { toast } from '../../shared/components/toast'
import { createCrew, fetchCandidates } from '../../shared/services/relayApi'
import { shrinkPhoto, uploadMedia } from '../../shared/services/mediaApi'
import { useRelay } from '../../shared/store/relayStore'
import { toUser } from '../../shared/store/remoteAuthors'
import type { User } from '../../shared/types/models'

export function PeoplePicker({ picked, onChange, exclude = [] }: { picked: string[]; onChange: (ids: string[]) => void; exclude?: string[] }) {
  const [people, setPeople] = useState<User[] | null>(null)
  const [q, setQ] = useState('')
  useEffect(() => { void fetchCandidates().then((list) => setPeople(list.map(toUser)), () => setPeople([])) }, [])
  if (!people) return <p className="muted pad">Loading…</p>
  const shown = people.filter((p) => !exclude.includes(p.id) && `${p.name} ${p.handle}`.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <>
      <input className="input search-field" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people" aria-label="Search people" />
      <ul className="list pick-list">
        {shown.map((p) => {
          const on = picked.includes(p.id)
          return (
            <li key={p.id}>
              <label className="pick-row">
                <Avatar user={p} size={40} story="off" />
                <span className="grow"><strong>{p.name}</strong><small>@{p.handle}</small></span>
                <input type="checkbox" checked={on} onChange={() => onChange(on ? picked.filter((x) => x !== p.id) : [...picked, p.id])} />
              </label>
            </li>
          )
        })}
      </ul>
      {!shown.length && <p className="muted pad">People who follow you or have messaged you appear here. Others can join with the invite link.</p>}
    </>
  )
}

export function PhotoButton({ url, name, onUrl }: { url?: string; name: string; onUrl: (url: string) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  async function pick(file?: File) {
    if (!file) return
    setBusy(true)
    try {
      onUrl(await uploadMedia(await shrinkPhoto(file, 800), 'photo', () => {}, new AbortController().signal))
    } catch (e) {
      toast(e instanceof Error ? e.message : 'That photo could not be added.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <button type="button" className="crew-photo" aria-label="Choose a Crew photo" disabled={busy} onClick={() => input.current?.click()}>
      {url ? <img src={url} alt="" /> : <span>{name.trim().slice(0, 2).toUpperCase() || <Camera size={28} />}</span>}
      <i aria-hidden="true"><Camera size={14} /></i>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
    </button>
  )
}

export function NewCrewSheet({ onDone, onClose }: { onDone: (id: string) => void; onClose: () => void }) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [photo, setPhoto] = useState<string>()
  const [members, setMembers] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || saving) return
    setSaving(true)
    try {
      const id = await createCrew({ name: name.trim(), description: description.trim(), photo, members })
      await useRelay.getState().refresh()
      onDone(id)
    } catch (err) {
      toast(err instanceof Error ? err.message : 'The Crew could not be made.')
      setSaving(false)
    }
  }

  return (
    <BottomSheet title="New Crew" size="full" onClose={onClose}
      footer={<button type="submit" form="new-crew" className="button primary grow" disabled={!name.trim() || saving}>Create Crew{members.length ? ` with ${members.length}` : ''}</button>}>
      <form id="new-crew" className="crew-form" onSubmit={submit}>
        <PhotoButton url={photo} name={name} onUrl={setPhoto} />
        <label>Name<input className="input" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} placeholder="Crew name" /></label>
        <label>Description<input className="input" value={description} maxLength={300} onChange={(e) => setDescription(e.target.value)} placeholder="What is it for? (optional)" /></label>
      </form>
      <h3 className="section-label">Add people</h3>
      <PeoplePicker picked={members} onChange={setMembers} />
    </BottomSheet>
  )
}
