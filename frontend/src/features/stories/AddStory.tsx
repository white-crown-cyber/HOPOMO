// Preview the chosen photo or video, pick who sees it, and share it.
import { useEffect, useRef, useState } from 'react'
import Modal from '../../shared/components/Modal'
import { toast } from '../../shared/components/toast'
import { MAX_PHOTO_MB, MAX_VIDEO_MB, MAX_VIDEO_SECONDS, readVideo, shrinkPhoto, uploadMedia } from '../../shared/services/mediaApi'
import { addStory, type Story } from '../../shared/services/storiesApi'

export default function AddStory({ file, onClose, onDone }: { file: File; onClose: () => void; onDone: () => void }) {
  const kind: Story['kind'] = file.type.startsWith('video') ? 'video' : 'photo'
  const [preview, setPreview] = useState<string>()
  useEffect(() => {
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  const [audience, setAudience] = useState<Story['audience']>('followers')
  const [percent, setPercent] = useState<number>()
  const upload = useRef<AbortController | null>(null)
  useEffect(() => () => upload.current?.abort(), [])

  async function share() {
    const control = new AbortController()
    upload.current = control
    setPercent(0)
    try {
      if (file.size > (kind === 'video' ? MAX_VIDEO_MB : MAX_PHOTO_MB) * 1024 * 1024) throw new Error(`That file is too large. Videos up to ${MAX_VIDEO_MB} MB, photos up to ${MAX_PHOTO_MB} MB.`)
      if (kind === 'video' && (await readVideo(file)).duration > MAX_VIDEO_SECONDS + 1) throw new Error(`Videos can be up to ${MAX_VIDEO_SECONDS} seconds.`)
      const url = await uploadMedia(kind === 'photo' ? await shrinkPhoto(file) : file, kind, setPercent, control.signal)
      await addStory(kind, url, audience)
      toast('Story shared')
      onDone()
    } catch (e) {
      if (control.signal.aborted) return
      toast(e instanceof Error ? e.message : 'Could not share the story.')
      setPercent(undefined)
    }
  }

  return (
    <Modal title="Your story" onClose={onClose}>
      {kind === 'video'
        ? <video className="story-preview" src={preview} controls playsInline />
        : <img className="story-preview" src={preview} alt="Your story" />}
      <fieldset className="story-audience">
        <legend className="muted">Who can see it? It disappears after 24 hours.</legend>
        <label><input type="radio" name="audience" checked={audience === 'followers'} onChange={() => setAudience('followers')} />Followers</label>
        <label><input type="radio" name="audience" checked={audience === 'bonded'} onChange={() => setAudience('bonded')} />Bonded only</label>
      </fieldset>
      <div className="row">
        <button className="button grow" onClick={onClose}>Cancel</button>
        <button className="button primary grow" disabled={percent !== undefined} onClick={() => void share()}>{percent === undefined ? 'Share story' : `Sharing… ${percent}%`}</button>
      </div>
    </Modal>
  )
}
