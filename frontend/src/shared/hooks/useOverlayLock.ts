// One shared rule for everything that floats above the page (bottom sheets, dialogs, the Create panel, menus' catcher).
// While at least one overlay is open the page behind it cannot be scrolled, tapped or focused (`inert`).
// Focus goes back to where it was when the last overlay closes.
import { useEffect } from 'react'

let open = 0
let returnTo: Element | null = null

function lock() {
  if (open++ > 0) return
  returnTo = document.activeElement
  document.body.style.overflow = 'hidden'
  document.getElementById('root')?.setAttribute('inert', '')
}

function unlock() {
  if (--open > 0) return
  open = 0
  document.body.style.overflow = ''
  document.getElementById('root')?.removeAttribute('inert')
  if (returnTo instanceof HTMLElement && document.contains(returnTo)) returnTo.focus({ preventScroll: true })
  returnTo = null
}

export function useOverlayLock(active = true) {
  useEffect(() => {
    if (!active) return
    lock()
    return unlock
  }, [active])
}
