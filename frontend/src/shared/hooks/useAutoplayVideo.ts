// Feed videos: play (muted) while mostly on screen, pause when not. Only one feed video plays at a time.
// A video the person paused by hand stays paused until it has left the screen and come back.
import { useEffect, type RefObject } from 'react'
import { useUiStore } from '../store/uiStore'

const VISIBLE = 0.6
let current: HTMLVideoElement | null = null

export function useAutoplayVideo(ref: RefObject<HTMLVideoElement | null>, enabled = true) {
  const preference = useUiStore((s) => s.autoplay)
  useEffect(() => {
    const el = ref.current
    if (!el || !enabled || !preference || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let visible = false
    let heldByPerson = false
    let ours = false // a pause we caused ourselves (scrolled away, another video started)

    const start = () => {
      if (!visible || heldByPerson || document.hidden) return
      if (current && current !== el) current.pause()
      current = el
      void el.play().catch(() => { /* blocked by the browser: the poster and the controls stay */ })
    }
    const stop = () => { ours = true; el.pause() }

    const watcher = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= VISIBLE
      if (visible) start()
      else { heldByPerson = false; if (!el.paused) stop() }
    }, { threshold: [0, VISIBLE] })
    watcher.observe(el)

    const onPause = () => { if (ours) ours = false; else if (visible) heldByPerson = true }
    const onPlay = () => { heldByPerson = false; if (current && current !== el) current.pause(); current = el }
    const onHidden = () => { if (document.hidden) { if (!el.paused) stop() } else start() }
    el.addEventListener('pause', onPause)
    el.addEventListener('play', onPlay)
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      watcher.disconnect()
      el.removeEventListener('pause', onPause)
      el.removeEventListener('play', onPlay)
      document.removeEventListener('visibilitychange', onHidden)
      if (current === el) current = null
    }
  }, [ref, enabled, preference])
}
