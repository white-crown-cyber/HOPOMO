// The photo and microphone buttons beside the message box.
import { useEffect, useRef, useState } from 'react'
import { Image, Mic, Send, Trash2 } from 'lucide-react'
import { enhanceVoice, MICROPHONE } from './enhanceVoice'
import { toast } from '../../shared/components/toast'
import { shrinkPhoto, uploadMedia, MAX_PHOTO_MB } from '../../shared/services/mediaApi'
import type { Attachment } from '../../shared/services/relayApi'

const MAX_VOICE_SECONDS = 60

interface Props { onSend: (media: Attachment) => Promise<boolean> }

export default function Attach({ onSend }: Props) {
  const [busy, setBusy] = useState(false)
  const [seconds, setSeconds] = useState<number>() // set while recording
  const recorder = useRef<MediaRecorder | null>(null)
  const keep = useRef(false)
  const picker = useRef<HTMLInputElement>(null)
  const recording = seconds !== undefined

  // Leaving the chat throws an unfinished recording away and frees the microphone.
  useEffect(() => () => { keep.current = false; if (recorder.current?.state === 'recording') recorder.current.stop() }, [])

  useEffect(() => {
    if (!recording) return
    const timer = setInterval(() => setSeconds((s) => (s === undefined ? s : s + 1)), 1000)
    return () => clearInterval(timer)
  }, [recording])

  useEffect(() => { if (seconds !== undefined && seconds >= MAX_VOICE_SECONDS) stop(true) }, [seconds])

  async function upload(file: Blob, mediaKind: Attachment['mediaKind']) {
    setBusy(true)
    try {
      const mediaUrl = await uploadMedia(file, mediaKind, () => {}, new AbortController().signal)
      await onSend({ mediaUrl, mediaKind })
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not send it.')
    } finally {
      setBusy(false)
    }
  }

  async function photo(file?: File) {
    if (!file) return
    if (file.size > MAX_PHOTO_MB * 1024 * 1024) return toast(`Photos can be up to ${MAX_PHOTO_MB} MB.`)
    try {
      await upload(await shrinkPhoto(file), 'photo')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'That photo could not be opened.')
    }
  }

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(MICROPHONE)
      const voice = await enhanceVoice(stream)
      const media = new MediaRecorder(voice.stream)
      const parts: Blob[] = []
      media.ondataavailable = (e) => parts.push(e.data)
      media.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        voice.close()
        if (keep.current) void upload(new Blob(parts, { type: media.mimeType }), 'voice')
      }
      recorder.current = media
      media.start()
      setSeconds(0)
    } catch {
      toast('Allow the microphone to record a voice message.')
    }
  }

  function stop(send: boolean) {
    keep.current = send
    setSeconds(undefined)
    if (recorder.current?.state === 'recording') recorder.current.stop()
  }

  if (recording) {
    return (
      <div className="recording" role="group" aria-label="Recording a voice message">
        <button type="button" className="icon-button" aria-label="Delete recording" onClick={() => stop(false)}><Trash2 size={20} /></button>
        <span className="grow" role="status">Recording 0:{String(seconds).padStart(2, '0')}</span>
        <button type="button" className="button primary" aria-label="Send voice message" onClick={() => stop(true)}><Send size={20} /></button>
      </div>
    )
  }

  return (
    <div className="attach">
      <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => { void photo(e.target.files?.[0]); e.target.value = '' }} />
      <button type="button" className="icon-button" aria-label="Send a photo" disabled={busy} onClick={() => picker.current?.click()}><Image size={22} /></button>
      <button type="button" className="icon-button" aria-label="Record a voice message" disabled={busy} onClick={() => void start()}><Mic size={22} /></button>
      {busy && <span className="muted small" role="status">Sending…</span>}
    </div>
  )
}
