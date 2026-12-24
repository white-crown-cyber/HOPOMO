import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Home, Zap } from 'lucide-react'
import { toast } from '../../shared/components/toast'
import { useApp } from '../../shared/store/appStore'
import { createPost, toPost, type CreatePostInput } from '../../shared/services/postsApi'
import { Picture, Video } from '../../shared/components/Media'
import './create.css'

const titles: Record<string, string> = { photo: 'New photo post', text: 'New text post', video: 'New short video' }

// Snips is a video-only feed; text and photo posts only go to Home.
const SNIPS_KINDS: ('text' | 'photo' | 'video')[] = ['video']

export default function CreatePage() {
  const { kind: raw } = useParams()
  const kind: 'photo' | 'text' | 'video' = raw === 'photo' || raw === 'video' ? raw : 'text'
  const [dest, setDest] = useState<'home' | 'snips'>('home')
  const [text, setText] = useState('')
  const [media, setMedia] = useState<string>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const addPost = useApp((s) => s.addPost)
  const navigate = useNavigate()

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setBusy(true)
    setError('')
    try {
      const url = URL.createObjectURL(file)
      setMedia(url)
      
      if (kind === 'video') {
        const v = document.createElement('video')
        v.preload = 'metadata'
        v.src = url
        await new Promise<void>((resolve) => {
          v.onloadedmetadata = () => { resolve() }
          v.onerror = () => { resolve() }
        })
        const seconds = Math.floor(v.duration || 0)
        if (dest === 'snips' && seconds > 1200) {
          setError(`Snips videos cannot exceed 20 minutes (1200s). This video is ${seconds}s.`)
        }
      }
    } catch {
      setError(`That ${kind} could not be opened. Try another file.`)
    } finally {
      setBusy(false)
    }
  }

  async function doSubmit(event: FormEvent) {
    event.preventDefault()
    // Defense in depth: never submit a combination that cannot appear in its feed.
    if (dest === 'snips' && !SNIPS_KINDS.includes(kind)) {
      setError('Only videos can be posted to Snips. Text and photo posts must go to Home.')
      return
    }
    if (kind !== 'text' && !media) {
      setError(`Please select a ${kind} file.`)
      return
    }
    if (kind === 'text' && !text.trim()) {
      setError('Post text cannot be empty.')
      return
    }
    // Media posts use temporary blob: URLs which cannot be persisted.
    // Block publishing until permanent storage is configured.
    if (kind !== 'text' && media?.startsWith('blob:')) {
      setError('Media publishing is not available yet. Permanent storage is not configured.')
      return
    }

    setSaving(true)
    setError('')
    try {
      const input: CreatePostInput = {
        kind,
        destination: dest,
        text: text.trim(),
        mediaUrl: media,
        posterUrl: media,
        // In a real app, we'd extract and send actual duration/aspect ratio
        videoDurationSec: undefined,
        videoAspectRatio: undefined,
      }

      const result = await createPost(input)
      addPost(toPost(result))
      toast('Post published successfully')
      navigate('/', { replace: true })
    } catch (e: any) {
      setError(e instanceof Error ? e.message : 'Could not publish post.')
    } finally {
      setSaving(false)
    }
  }

  const ready = kind === 'text' ? text.trim().length > 0 : false

  useEffect(() => {
    // Snips only shows videos: a text/photo post can never appear there.
    if (kind !== 'video' && dest === 'snips') {
      setDest('home')
    }
  }, [kind, dest])

  useEffect(() => {
    // If user changes destination for an existing video, re-validate duration
    if (kind === 'video' && media && dest === 'snips') {
      const v = document.createElement('video')
      v.preload = 'metadata'
      v.src = media
      v.onloadedmetadata = () => {
        if (v.duration > 1200) {
          setError(`Snips videos cannot exceed 20 minutes (1200s). This video is ${Math.floor(v.duration)}s.`)
        } else {
          setError('')
        }
      }
    } else {
      setError('')
    }
  }, [dest, kind, media])

  return (
    <div className="page create-page">
      <form onSubmit={doSubmit}>
        <div className="editor-bar">
          <button type="button" className="icon-button" aria-label="Back" onClick={() => navigate(-1)}>
            <ArrowLeft size={22} />
          </button>
          <h1 className="grow">{titles[kind]}</h1>
          <button className="button primary" disabled={!ready || busy || saving || !!error}>
            {saving ? 'Posting...' : 'Post'}
          </button>
        </div>

        {kind !== 'text' && (
          <div className="media-preview">
            {media ? (
              <div className="media">
                {kind === 'photo' ? (
                  <Picture src={media} alt="Preview" />
                ) : (
                  <Video src={media} label="Preview" />
                )}
              </div>
            ) : null}
            <label className="file">
              <input type="file" accept={kind === 'photo' ? 'image/*' : 'video/*'} onChange={choose} />
              {busy ? 'Opening...' : media ? `Change ${kind}` : `Select ${kind}`}
            </label>
          </div>
        )}

        <label className="field caption">
          <span className="muted small">{kind === 'text' ? 'What\'s on your mind?' : 'Add a caption (optional)'}</span>
          <textarea 
            className="input" 
            maxLength={500} 
            value={text} 
            placeholder={kind === 'text' ? "Write something..." : "Type here..."}
            onChange={(e) => setText(e.target.value)} 
          />
        </label>

        <div className="destination-selector">
          <span className="muted small">Where should this appear?</span>
          <div className="destination-options">
            <label className={`destination-option ${dest === 'home' ? 'active' : ''}`}>
              <input type="radio" name="dest" value="home" checked={dest === 'home'} onChange={() => setDest('home')} />
              <Home size={16} />
              Home Feed
            </label>
            <label className={`destination-option ${dest === 'snips' ? 'active' : ''}`}>
              <input
                type="radio"
                name="dest"
                value="snips"
                checked={dest === 'snips'}
                disabled={!SNIPS_KINDS.includes(kind)}
                onChange={() => setDest('snips')}
              />
              <Zap size={16} />
              Snips
            </label>
          </div>
        </div>

        {error && <div className="error" role="alert">{error}</div>}

        <div className="create-note">
          {kind === 'text'
            ? 'Text posts are saved to the backend.'
            : 'Media publishing is not available yet. Permanent storage is not configured.'}
        </div>
      </form>
    </div>
  )
}
