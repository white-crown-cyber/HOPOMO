import { useRef } from 'react'
import { useEditorStore } from '../../store/editorStore'
import { importMediaFiles } from '../../logic/mediaController'
import './editor-layout.css'

export default function EditorLayout() {
  const inputRef = useRef<HTMLInputElement>(null)
  const assets = useEditorStore((state) => state.assets)

  async function handleFiles(files: FileList | null) {
    if (files) await importMediaFiles(Array.from(files))
  }

  return (
    <section className="editor">
      <header className="editor-topbar">
        <div><strong>HOPOMO</strong><span className="editor-label"> / VIDEO STUDIO</span></div>
        <div className="editor-actions">
          <button onClick={() => inputRef.current?.click()}>Import media</button>
          <input ref={inputRef} hidden type="file" multiple accept="video/*,image/*,audio/*"
            onChange={(event) => { void handleFiles(event.target.files); event.target.value = '' }} />
          <button className="export-button" disabled>Export (coming later)</button>
        </div>
      </header>
      <div className="editor-workspace">
        <aside className="editor-sidebar">
          <h3>Media</h3>
          <p>{assets.length ? `${assets.length} item(s) imported` : 'Import video, images or audio to begin.'}</p>
          <ul>{assets.map((asset) => <li key={asset.id}>{asset.name}</li>)}</ul>
        </aside>
        <section className="preview-area">
          <div className="preview-screen">
            <span>PREVIEW</span>
            <p>Your video preview will appear here.</p>
          </div>
        </section>
        <aside className="properties-panel"><h3>Properties</h3><p>Select an item to edit its settings.</p></aside>
      </div>
      <section className="timeline-area">
        <div className="timeline-heading"><strong>Timeline</strong><span>00:00:00</span></div>
        <div className="timeline-track"><span>Video track</span></div>
        <div className="timeline-track"><span>Audio track</span></div>
      </section>
    </section>
  )
}
