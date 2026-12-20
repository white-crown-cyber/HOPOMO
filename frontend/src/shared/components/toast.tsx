import { create } from 'zustand'
import './toast.css'

const useToast = create<{ text: string }>(() => ({ text: '' }))
let timer: number

export function toast(text: string) {
  window.clearTimeout(timer)
  useToast.setState({ text })
  timer = window.setTimeout(() => useToast.setState({ text: '' }), 3000)
}

export function Toaster() {
  const text = useToast((s) => s.text)
  return (
    <div className="toast-region" role="status" aria-live="polite" aria-atomic="true">
      {text && <div className="toast">{text}</div>}
    </div>
  )
}