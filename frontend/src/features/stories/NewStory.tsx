// The plus button that adds to your story. Several photos or videos can be picked and are shared one after another.
import { useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { useStories } from '../../shared/store/storyStore'
import AddStory from './AddStory'
import './stories.css'

export default function NewStory({ className = 'story-new', size = 16 }: { className?: string; size?: number }) {
  const [files, setFiles] = useState<File[]>([])
  const picker = useRef<HTMLInputElement>(null)
  const refresh = useStories((s) => s.refresh)
  const next = () => setFiles((list) => list.slice(1))
  return (
    <>
      <button type="button" className={className} aria-label="Add to your story" onClick={() => picker.current?.click()}><Plus size={size} /></button>
      <input ref={picker} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { setFiles([...(e.target.files ?? [])].slice(0, 10)); e.target.value = '' }} />
      {files[0] && <AddStory key={`${files.length}-${files[0].name}`} file={files[0]} onClose={() => setFiles([])} onDone={() => { next(); void refresh() }} />}
    </>
  )
}
