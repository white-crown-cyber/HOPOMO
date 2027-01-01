// The plus button that adds to your story. Several photos or videos can be picked and are shared one after another.
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useStories } from '../../shared/store/storyStore'
import AddStory from './AddStory'
import Camera from '../../shared/components/camera/Camera'
import './stories.css'

export default function NewStory({ className = 'story-new', size = 16 }: { className?: string; size?: number }) {
  const [files, setFiles] = useState<File[]>([])
  const [camera, setCamera] = useState(false)
  const refresh = useStories((s) => s.refresh)
  const next = () => setFiles((list) => list.slice(1))
  const pick = (list: File[]) => { setCamera(false); setFiles(list.slice(0, 10)) }
  return (
    <>
      <button type="button" className={className} aria-label="Add to your story" onClick={() => setCamera(true)}><Plus size={size} /></button>
      {camera && <Camera maxSeconds={60} onShot={(file) => pick([file])} onGallery={pick} onClose={() => setCamera(false)} />}
      {files[0] && <AddStory key={`${files.length}-${files[0].name}`} file={files[0]} onClose={() => setFiles([])} onDone={() => { next(); void refresh() }} />}
    </>
  )
}
