// Asks before blocking.
import { useState } from 'react'
import Modal from '../../shared/components/Modal'
import { toast } from '../../shared/components/toast'
import { block } from './block'

export default function BlockModal({ userId, name, onClose, onDone }: { userId: string; name: string; onClose: () => void; onDone?: () => void }) {
  const [busy, setBusy] = useState(false)

  async function confirm() {
    setBusy(true)
    try {
      await block(userId)
      toast(`You blocked ${name}`)
      onClose()
      onDone?.()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not block.')
      setBusy(false)
    }
  }

  return (
    <Modal title={`Block ${name}?`} onClose={onClose}>
      <p>You will not see each other's posts, comments or messages, and you will both stop following. They are not told. You can unblock them in Settings.</p>
      <div className="row">
        <button className="button grow" onClick={onClose}>Cancel</button>
        <button className="button primary grow" disabled={busy} onClick={() => void confirm()}>Block</button>
      </div>
    </Modal>
  )
}
