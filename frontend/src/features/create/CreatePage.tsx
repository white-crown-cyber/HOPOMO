import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useNavigate, useParams, useLocation } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { HomeIcon, SnipsIcon } from '../../shared/icons/icons'
import { toast } from '../../shared/components/toast'
import { usePendingVideo } from '../../shared/store/pendingVideo'
import { useApp } from '../../shared/store/appStore'
import { createPost, toPost, type CreatePostInput } from '../../shared/services/postsApi'
import { Picture, Video } from '../../shared/components/Media'
import { readVideo, shrinkPhoto, uploadMedia, MAX_PHOTO_MB, MAX_VIDEO_MB, MAX_VIDEO_SECONDS } from '../../shared/services/mediaApi'
import Camera from '../../shared/components/camera/Camera'
import EmojiPicker from '../../shared/components/EmojiPicker'
import RichTextEditor from './RichTextEditor'
import AudienceSelector from './AudienceSelector'
import type { Visibility } from '../../shared/types/models'
import './create.css'

const titles: Record<string, string> = { photo: 'New photo post', text: 'New text post', video: 'New short video' }

// Snips is a video-only feed; text and photo posts only go to Home.
const SNIPS_KINDS: ('text' | 'photo' | 'video')[] = ['video']

export default function CreatePage() {
  const { kind: raw } = useParams()
  const kind: 'photo' | 'text' | 'video' = raw === 'photo' || raw === 'video' ? raw : 'text'
  // "Snips" in the create menu arrives with Snips chosen; a short video is for Home.
  const toSnips = kind === 'video' && new URLSearchParams(useLocation().search).get('to') === 'snips'
  const [dest, setDest] = useState<'home' | 'snips'>(toSnips ? 'snips' : 'home')
  useEffect(() => setDest(toSnips ? 'snips' : 'home'), [toSnips])
  const [text, setText] = useState('')
  const [visibility, setVisibility] = useState<Visibility>('public')
  const [media, setMedia] = useState<{ file: Blob; preview: string; duration?: number; ratio?: number }>()
  const [more, setMore] = useState<{ file: Blob; preview: string }[]>([])
  const [thumb, setThumb] = useState<{ file: Blob; preview: string }>()
  const [progress, setProgress] = useState<number>()
  const caption = useRef<HTMLTextAreaElement>(null)
  const uploading = useRef<AbortController | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [camera, setCamera] = useState(false)
  const [saving, setSaving] = useState(false)
  const addPost = useApp((s) => s.addPost)
  const navigate = useNavigate()

  // A video made in Studio arrives ready to post.
  useEffect(() => {
    const made = usePendingVideo.getState().video
    if (kind !== 'video' || !made) return
    setMedia({ ...made, preview: URL.createObjectURL(made.file) })
    // Cleared a moment later, so a development double-run still finds it.
    const timer = window.setTimeout(() => usePendingVideo.setState({ video: undefined }), 500)
    return () => window.clearTimeout(timer)
  }, [kind])

  // Leaving the page cancels an unfinished upload, so nothing gets posted behind your back.
  useEffect(() => () => uploading.current?.abort(), [])

  const preview = media?.preview
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  async function chooseThumb(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const photo = await shrinkPhoto(file)
      setThumb({ file: photo, preview: URL.createObjectURL(photo) })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That photo could not be opened.')
    }
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])].slice(0, 10)
    event.target.value = ''
    void take(files)
  }

  async function take(files: File[]) {
    const file = files[0]
    if (!file) return
    setBusy(true)
    setError('')
    setMedia(undefined)
    setMore([])
    setThumb(undefined)
    try {
      if (kind === 'photo') {
        const photo = await shrinkPhoto(file)
        if (photo.size > MAX_PHOTO_MB * 1024 * 1024) throw new Error(`Photos must be under ${MAX_PHOTO_MB} MB.`)
        setMedia({ file: photo, preview: URL.createObjectURL(photo) })
        const rest = []
        for (const next of files.slice(1)) {
          const small = await shrinkPhoto(next)
          rest.push({ file: small, preview: URL.createObjectURL(small) })
        }
        setMore(rest)
      } else {
        if (file.size > MAX_VIDEO_MB * 1024 * 1024) throw new Error(`Videos must be under ${MAX_VIDEO_MB} MB.`)
        const { duration, ratio } = await readVideo(file)
        // Allow the few extra milliseconds phones often add to a 60 second clip.
        if (duration >= MAX_VIDEO_SECONDS + 1) {
          throw new Error(`Videos can be up to ${MAX_VIDEO_SECONDS} seconds. This one is ${Math.floor(duration)} seconds.`)
        }
        setMedia({ file, preview: URL.createObjectURL(file), duration: Math.min(MAX_VIDEO_SECONDS, Math.floor(duration)), ratio })
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : `That ${kind} could not be opened. Try another file.`)
    } finally {
      setBusy(false)
    }
  }

  const plainText = text.replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;/g, ' ').trim()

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
    if (kind === 'text' && !plainText) {
      setError('Post text cannot be empty.')
      return
    }
    setSaving(true)
    setError('')
    try {
      let mediaUrl: string | undefined
      if (media && kind !== 'text') {
        uploading.current = new AbortController()
        setProgress(0)
        mediaUrl = await uploadMedia(media.file, kind, setProgress, uploading.current.signal)
      }
      const moreMedia: string[] = []
      for (const next of more) moreMedia.push(await uploadMedia(next.file, 'photo', setProgress, uploading.current!.signal))
      const thumbnail = thumb ? await uploadMedia(thumb.file, 'photo', setProgress, uploading.current!.signal) : undefined
      const input: CreatePostInput = {
        kind,
        destination: dest,
        visibility,
        text: text.trim(),
        mediaUrl,
        moreMedia,
        thumbnail,
        videoDurationSec: media?.duration,
        videoAspectRatio: media?.ratio,
      }

      const result = await createPost(input)
      addPost(toPost(result))
      toast('Post published successfully')
      navigate('/', { replace: true })
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      setError(e instanceof Error ? e.message : 'Could not publish post.')
    } finally {
      setSaving(false)
      setProgress(undefined)
    }
  }

  const ready = kind === 'text' ? plainText.length > 0 : !!media

  useEffect(() => {
    // Snips only shows videos: a text/photo post can never appear there.
    if (kind !== 'video' && dest === 'snips') {
      setDest('home')
    }
  }, [kind, dest])

  return (
    <div className="page create-page">
      <form onSubmit={doSubmit}>
        <div className="editor-bar">
          <button type="button" className="icon-button" aria-label="Back" onClick={() => navigate(-1)}>
            <ArrowLeft size={22} />
          </button>
          <h1 className="grow">{(toSnips ? 'New Snip' : titles[kind])}</h1>
          <button className="button primary" disabled={!ready || busy || saving}>
            {saving ? 'Posting...' : 'Post'}
          </button>
        </div>

        {kind !== 'text' && (
          <div className="media-preview">
            {media ? (
              <div className="media">
                {kind === 'photo' ? (
                  <Picture src={media.preview} alt="Preview" />
                ) : (
                  <Video src={media.preview} label="Preview" />
                )}
              </div>
            ) : null}
            {more.length > 0 && (
              <ul className="picked" aria-label="More photos">
                {more.map((m) => <li key={m.preview}><img src={m.preview} alt="" /></li>)}
              </ul>
            )}
            {kind === 'video' && media && (
              <label className="file thumb-pick">
                <input type="file" accept="image/*" disabled={saving} onChange={chooseThumb} />
                {thumb && <img src={thumb.preview} alt="" />}
                {thumb ? 'Change thumbnail' : 'Choose a thumbnail (optional)'}
              </label>
            )}
            <label className="file">
              <input type="file" multiple={kind === 'photo'} accept={kind === 'photo' ? 'image/*' : 'video/*'} disabled={saving} onChange={choose} />
              {busy ? 'Opening...' : media ? `Change ${kind}` : `Select ${kind}`}
            </label>
            <button type="button" className="file" disabled={saving || busy} onClick={() => setCamera(true)}>Open Hopomo camera</button>
            {camera && <Camera start={kind === 'video' ? 'video' : 'photo'} only onShot={(file) => { setCamera(false); void take([file]) }} onClose={() => setCamera(false)} />}
            <p className="create-note">
              {kind === 'photo' ? `Up to 10 photos, ${MAX_PHOTO_MB} MB each.` : `Videos up to ${MAX_VIDEO_SECONDS} seconds and ${MAX_VIDEO_MB} MB.`}
            </p>
          </div>
        )}

        {progress !== undefined && (
          <div className="upload-progress" role="status">
            <progress max={100} value={progress} aria-label="Upload progress" />
            <span className="muted small">{progress < 100 ? `Uploading ${progress}%` : 'Finishing…'}</span>
          </div>
        )}

        {kind === 'text' ? (
          <div className="field caption">
            <span className="muted small">What's on your mind?</span>
            <RichTextEditor value={text} onChange={setText} disabled={saving} />
          </div>
        ) : (
          <div className="field caption">
            <span className="muted small">Add a caption (optional)</span>
            <EmojiPicker target={caption} below disabled={saving} />
            <textarea ref={caption} aria-label="Caption" className="input" maxLength={3000} value={text} placeholder="Type here..."
              onChange={(e) => setText(e.target.value)} />
          </div>
        )}

        <div className="destination-selector">
          <span className="muted small">Where should this appear?</span>
          <div className="destination-options">
            <label className={`destination-option ${dest === 'home' ? 'active' : ''}`}>
              <input type="radio" name="dest" value="home" checked={dest === 'home'} onChange={() => setDest('home')} />
              <HomeIcon size={18} />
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
              <SnipsIcon size={18} />
              Snips
            </label>
          </div>
        </div>

        <AudienceSelector value={visibility} onChange={setVisibility} />

        {error && <div className="error" role="alert">{error}</div>}
      </form>
    </div>
  )
}
