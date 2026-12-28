// Edit Signature: banner, picture, name, username, bio and location. Saved on this device only.
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Trash2 } from 'lucide-react'
import Avatar from '../../shared/components/Avatar'
import EmojiPicker from '../../shared/components/EmojiPicker'
import { toast } from '../../shared/components/toast'
import { useApp, useMe, useUsers } from '../../shared/store/appStore'
import { useAuth } from '../../shared/store/authStore'
import type { User } from '../../shared/types/models'
import { resizeImage } from '../../shared/utils/image'
import './profile.css'

export default function EditProfilePage() {
  const me = useMe()
  const others = useUsers().filter((u) => u.id !== me.id)
  const updateMe = useApp((s) => s.updateMe)
  const navigate = useNavigate()
  const signedIn = useAuth((s) => s.status === 'signedIn')
  const saveProfile = useAuth((s) => s.saveProfile)
  const [saving, setSaving] = useState(false)
  const [draft, setDraft] = useState<User>(me)
  const [error, setError] = useState('')
  const bioField = useRef<HTMLTextAreaElement>(null)
  const set = (patch: Partial<User>) => setDraft({ ...draft, ...patch })

  async function picture(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    try { set({ avatar: await resizeImage(file, 256) }) } catch { setError('That picture could not be opened.') }
  }

  async function banner(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try { set({ banner: await resizeImage(file, 1200) }); setError('') } catch { setError('That picture could not be opened.') }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    if (!draft.name.trim()) return setError('Add your name.')
    if (!/^[a-z0-9._]{3,24}$/.test(draft.handle)) return setError('Signature ID: 3 to 24 letters, numbers, dots or underscores.')
    if (others.some((u) => u.handle === draft.handle)) return setError('That Signature ID is taken.')
    const name = draft.name.trim()
    const bio = draft.bio.startsWith('Write a short bio') ? '' : draft.bio.trim()
    const deviceOnly = { location: draft.location?.trim() || undefined, avatar: draft.avatar, banner: draft.banner }

    if (signedIn) {
      setSaving(true)
      const problem = await saveProfile({
        username: draft.handle,
        displayName: name,
        bio,
        avatarUrl: draft.avatar ?? null,
        bannerUrl: draft.banner ?? null,
        location: deviceOnly.location ?? null,
      })
      setSaving(false)
      if (problem) return setError(problem)
      // The server now owns these: drop older device copies so they cannot hide it.
      const { name: _n, handle: _h, bio: _b, avatar: _a, banner: _c, location: _l, ...rest } = useApp.getState().myProfile
      useApp.setState({ myProfile: rest })
      toast('Signature saved')
    } else {
      updateMe({ name, handle: draft.handle, bio, ...deviceOnly })
      toast('Signature saved on this device')
    }
    navigate('/signature')
  }

  return (
    <form className="page" onSubmit={submit} noValidate>
      <div className="editor-bar">
        <button type="button" className="icon-button" aria-label="Back" onClick={() => navigate(-1)}><ArrowLeft size={22} /></button>
        <h1 className="grow">Edit Signature</h1>
        <button className="button primary" disabled={saving}>Save</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="edit-photo">
        <strong>Signature Banner</strong>
        <div className="edit-banner">{draft.banner ? <img src={draft.banner} alt="" /> : <div className="banner-empty" />}</div>
        <div className="row">
          <label className="button file">{draft.banner ? 'Change banner' : 'Add banner'}<input type="file" accept="image/*" onChange={banner} /></label>
          {draft.banner && <button type="button" className="link remove-option" onClick={() => set({ banner: undefined })}><Trash2 size={16} /> Remove</button>}
        </div>
        <strong>Signature Picture</strong>
        <Avatar user={draft} size={88} story="off" />
        <div className="row">
          <label className="button file">Change picture<input type="file" accept="image/*" onChange={picture} /></label>
          {draft.avatar && <button type="button" className="link remove-option" onClick={() => set({ avatar: undefined })}><Trash2 size={16} /> Remove</button>}
        </div>
      </div>
      <label className="field">Signature Name<input className="input" value={draft.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} /></label>
      <label className="field">Signature ID<input className="input" value={draft.handle} maxLength={24} autoCapitalize="none" onChange={(e) => set({ handle: e.target.value.toLowerCase() })} /></label>
      <div className="field">
        <label htmlFor="bio">Bio</label>
        <EmojiPicker target={bioField} below />
        <textarea id="bio" ref={bioField} className="input" value={draft.bio.startsWith('Write a short bio') ? '' : draft.bio} maxLength={160} onChange={(e) => set({ bio: e.target.value })} />
      </div>
      <label className="field">Location<input className="input" value={draft.location ?? ''} maxLength={60} onChange={(e) => set({ location: e.target.value })} /></label>
    </form>
  )
}
