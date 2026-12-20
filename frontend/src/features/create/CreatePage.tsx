// Create a photo, text or short video post. Posts stay on this device until there is a backend.
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Picture, Video } from '../../shared/components/Media'
import { toast } from '../../shared/components/toast'
import { useApp } from '../../shared/store/appStore'
import type { PostKind } from '../../shared/types/models'
import { resizeImage } from '../../shared/utils/image'
import './create.css'

const titles: Record<PostKind, string> = { photo: 'New photo post', text: 'New text post', video: 'New short video' }
const MAX_SECONDS = 90

export default function CreatePage() {
  const { kind: raw } = useParams()
  const kind: PostKind = raw === 'photo' || raw === 'video' ? raw : 'text'
  return <Form key={kind} kind={kind} />
}

function Form({ kind }: { kind: PostKind }) {
  const [text, setText] = useState('')
  const [media, setMedia] = useState<string>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const addPost = useApp((s) => s.addPost)
  const navigate = useNavigate()
  const ready = kind === 'text' ? text.trim().length > 0 : !!media

  useEffect(() => { setError('') }, [media])

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      if (kind === 'photo') setMedia(await resizeImage(file))
      else {
        const url = URL.createObjectURL(file)
        const seconds = await duration(url)
        if (seconds > MAX_SECONDS) { URL.revokeObjectURL(url); setError(`Choose a video of ${MAX_SECONDS} seconds or less.`) }
        else setMedia(url)
      }
    } catch {
      setError(`That ${kind} could not be opened. Try another file.`)
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!ready) return
    addPost({ id: `local-${Date.now()}`, authorId: 'me', kind, text: text.trim(), media, createdAt: Date.now(), likes: 0, reposts: 0, comments: [] })
    toast('Posted on this device only')
    navigate('/')
  }

  return (
    <form className="page" onSubmit={submit}>
      <div className="editor-bar">
        <button type="button" className="icon-button" aria-label="Back" onClick={() => navigate(-1)}><ArrowLeft size={22} /></button>
        <h1 className="grow">{titles[kind]}</h1>
        <button className="button primary" disabled={!ready || busy}>Post</button>
      </div>
      {kind !== 'text' && (
        <>
          {media && (kind === 'photo' ? <Picture src={media} alt="Your chosen photo" /> : <Video src={media} label="Your chosen video" />)}
          <label className="button file">
            {busy ? 'Opening…' : media ? `Choose another ${kind}` : `Choose a ${kind}`}
            <input type="file" accept={kind === 'photo' ? 'image/*' : 'video/*'} onChange={choose} />
          </label>
        </>
      )}
      <label className="field">
        {kind === 'text' ? 'Your post' : 'Caption (optional)'}
        <textarea className="input" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="muted">{kind === 'video' ? 'Videos stay only until you reload the page.' : 'Nothing is uploaded. This is saved in your browser only.'}</p>
    </form>
  )
}

function duration(url: string) {
  return new Promise<number>((resolve, reject) => {
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.onloadedmetadata = () => resolve(video.duration)
    video.onerror = () => reject(new Error('unreadable'))
    video.src = url
  })
}
