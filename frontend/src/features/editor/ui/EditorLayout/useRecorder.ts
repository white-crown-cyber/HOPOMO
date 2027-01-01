// Records the microphone while the video plays, for a voice-over.
import { useEffect, useRef, useState } from 'react'
import { toast } from '../../../../shared/components/toast'

export function useRecorder(onDone: (file: File) => void) {
  const [recording, setRecording] = useState(false)
  const recorder = useRef<MediaRecorder | null>(null)
  const done = useRef(onDone)
  done.current = onDone
  const gone = useRef(false)

  // Leaving Studio stops the microphone and throws the recording away.
  useEffect(() => {
    gone.current = false
    return () => { gone.current = true; if (recorder.current?.state === 'recording') recorder.current.stop() }
  }, [])

  async function begin() {
    if (recorder.current) return false
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      const release = () => stream.getTracks().forEach((t) => t.stop())
      if (gone.current) { release(); return false }
      const next = new MediaRecorder(stream)
      const parts: Blob[] = []
      next.ondataavailable = (e) => { if (e.data.size) parts.push(e.data) }
      next.onstop = () => {
        release()
        recorder.current = null
        if (gone.current) return
        setRecording(false)
        const type = next.mimeType.split(';')[0] || 'audio/webm'
        if (parts.length) done.current(new File(parts, 'Voice-over', { type }))
      }
      recorder.current = next
      next.start()
      setRecording(true)
      return true
    } catch {
      toast('Allow the microphone to record your voice')
      return false
    }
  }

  const finish = () => { if (recorder.current?.state === 'recording') recorder.current.stop() }
  return { recording, begin, finish }
}
