// Tell the Hopomo team about a post, Signature, comment, story or message.
import { useState } from 'react'
import Modal from '../../shared/components/Modal'
import { toast } from '../../shared/components/toast'
import { sendReport, type ReportType } from '../../shared/services/safetyApi'
import './safety.css'

const reasons = ['Spam or scam', 'Harassment or bullying', 'Hate speech', 'Nudity or sexual content', 'Violence or dangerous acts', 'Pretending to be someone else', 'Something else']

export default function ReportModal({ type, targetId, onClose }: { type: ReportType; targetId: string; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [sending, setSending] = useState(false)

  async function send() {
    setSending(true)
    try {
      await sendReport(type, targetId, details.trim() ? `${reason}: ${details.trim()}` : reason)
      toast('Report sent. Thank you.')
      onClose()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not send the report.')
      setSending(false)
    }
  }

  return (
    <Modal title={`Report this ${type === 'user' ? 'Signature' : type}`} onClose={onClose}>
      <fieldset className="report-reasons">
        <legend className="muted">What is wrong?</legend>
        {reasons.map((r) => (
          <label key={r}><input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} />{r}</label>
        ))}
      </fieldset>
      <textarea className="report-details" aria-label="More details (optional)" placeholder="More details (optional)" maxLength={200} value={details} onChange={(e) => setDetails(e.target.value)} />
      <div className="row">
        <button className="button grow" onClick={onClose}>Cancel</button>
        <button className="button primary grow" disabled={!reason || sending} onClick={() => void send()}>Send report</button>
      </div>
    </Modal>
  )
}
