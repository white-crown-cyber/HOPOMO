// The "+" button (photo, video, file, poll) and the microphone beside the message box.
import { useEffect, useRef, useState } from 'react'
import { BarChart3, FileText, Image, Mic, Plus, Send, Trash2, Video } from 'lucide-react'
import { startVoiceMessageRecorder, type VoiceRecorderSession } from './enhanceVoice'
import BottomSheet from '../../shared/components/BottomSheet'
import { toast } from '../../shared/components/toast'
import { FILE_TYPES, MAX_FILE_MB, MAX_PHOTO_MB, MAX_VIDEO_MB, MAX_VIDEO_SECONDS, readVideo, shrinkPhoto, uploadMedia } from '../../shared/services/mediaApi'
import type { Attachment } from '../../shared/services/relayApi'

const MAX_VOICE_SECONDS = 60

interface Props {
  onSend: (media: Attachment) => Promise<boolean>
  onPoll: () => void
  mic: boolean // hidden while there is text to send
  part: 'plus' | 'mic'
}

export default function Attach({ onSend, onPoll, mic, part }: Props) {
  const [busy, setBusy] = useState<number>() // upload percent
  const [seconds, setSeconds] = useState<number>() // set while recording
  const [open, setOpen] = useState(false)
  const recorder = useRef<VoiceRecorderSession | null>(null)
  const starting = useRef(false) // a second tap must not open a second microphone
  const gone = useRef(false)
  const photos = useRef<HTMLInputElement>(null)
  const videos = useRef<HTMLInputElement>(null)
  const files = useRef<HTMLInputElement>(null)
  const recording = seconds !== undefined

  // Leaving the chat throws an unfinished recording away and frees the microphone.
  useEffect(() => {
    gone.current = false
    return () => { gone.current = true; void recorder.current?.cancel(); recorder.current = null }
  }, [])

  useEffect(() => {
    if (!recording) return
    const timer = setInterval(() => setSeconds((s) => (s === undefined ? s : s + 1)), 1000)
    return () => clearInterval(timer)
  }, [recording])

  useEffect(() => { if (seconds !== undefined && seconds >= MAX_VOICE_SECONDS) void stop(true) }, [seconds])

  async function upload(file: Blob, mediaKind: Attachment['mediaKind'], fileName?: string) {
    setBusy(0)
    try {
      const mediaUrl = await uploadMedia(file, mediaKind, setBusy, new AbortController().signal)
      await onSend({ mediaUrl, mediaKind, fileName })
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not send it.')
    } finally {
      setBusy(undefined)
    }
  }

  async function pick(kind: 'photo' | 'video' | 'file', file?: File) {
    if (!file) return
    const limit = kind === 'photo' ? MAX_PHOTO_MB : kind === 'video' ? MAX_VIDEO_MB : MAX_FILE_MB
    if (file.size > limit * 1024 * 1024) return toast(`That is too large. The limit is ${limit} MB.`)
    try {
      if (kind === 'photo') return await upload(await shrinkPhoto(file), 'photo')
      if (kind === 'video') {
        const { duration } = await readVideo(file)
        if (duration > MAX_VIDEO_SECONDS + 1) return toast(`Videos can be up to ${MAX_VIDEO_SECONDS} seconds.`)
      }
      await upload(file, kind, kind === 'file' ? file.name : undefined)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'That could not be opened.')
    }
  }

  async function start() {
    if (starting.current || recorder.current) return
    starting.current = true
    try {
      const session = await startVoiceMessageRecorder('studio')
      // The chat was left while the browser was still asking for the microphone.
      if (gone.current) return void session.cancel()
      recorder.current = session
      setSeconds(0)
    } catch {
      toast('Allow the microphone to record a voice message.')
    } finally {
      starting.current = false
    }
  }

  async function stop(send: boolean) {
    const session = recorder.current
    recorder.current = null
    setSeconds(undefined)
    if (!session) return
    if (!send) return void session.cancel()
    // The recording is already cleaned. Trimming would turn it into a much larger WAV file.
    const { blob } = await session.finish({ trimSilence: false })
    await upload(blob, 'voice')
  }

  if (recording) {
    return (
      <div className="recording" role="group" aria-label="Recording a voice message">
        <button type="button" className="icon-button" aria-label="Delete recording" onClick={() => void stop(false)}><Trash2 size={20} /></button>
        <i className="rec-dot" aria-hidden="true" />
        <span className="grow" role="status">Recording 0:{String(seconds).padStart(2, '0')}</span>
        <button type="button" className="send-round" aria-label="Send voice message" onClick={() => void stop(true)}><Send size={20} /></button>
      </div>
    )
  }

  if (part === 'mic') {
    return (
      <>
        {busy !== undefined && <span className="uploading" role="status">{busy}%</span>}
        {mic && <button type="button" className="send-round" aria-label="Record a voice message" disabled={busy !== undefined} onClick={() => void start()}><Mic size={21} /></button>}
      </>
    )
  }

  const input = (ref: typeof photos, accept: string, kind: 'photo' | 'video' | 'file') =>
    <input ref={ref} type="file" accept={accept} hidden onChange={(e) => { void pick(kind, e.target.files?.[0]); e.target.value = '' }} />
  const choose = (action: () => void) => () => { setOpen(false); action() }

  return (
    <div className="attach">
      {input(photos, 'image/*', 'photo')}
      {input(videos, 'video/*', 'video')}
      {input(files, FILE_TYPES, 'file')}
      <button type="button" className="icon-button plus" aria-label="Attach" disabled={busy !== undefined} onClick={() => setOpen(true)}><Plus size={24} /></button>
      {busy !== undefined && <span className="uploading" role="status">{busy}%</span>}
      {open && (
        <BottomSheet title="Send" fit onClose={() => setOpen(false)}>
          <div className="attach-grid">
            <button type="button" onClick={choose(() => photos.current?.click())}><span className="t-photo"><Image size={24} /></span>Photo</button>
            <button type="button" onClick={choose(() => videos.current?.click())}><span className="t-video"><Video size={24} /></span>Video</button>
            <button type="button" onClick={choose(() => files.current?.click())}><span className="t-file"><FileText size={24} /></span>File</button>
            <button type="button" onClick={choose(onPoll)}><span className="t-poll"><BarChart3 size={24} /></span>Poll</button>
          </div>
        </BottomSheet>
      )}
    </div>
  )
}
