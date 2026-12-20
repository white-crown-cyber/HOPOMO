// Applies the theme (System / Light / Dark) to <html data-theme>. The same logic runs in index.html before first paint.
import { useEffect } from 'react'
import { useUiStore } from '../store/uiStore'

export function useTheme() {
  const theme = useUiStore((s) => s.theme)
  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: light)')
    const apply = () => {
      const resolved = theme === 'system' ? (query.matches ? 'light' : 'dark') : theme
      document.documentElement.dataset.theme = resolved
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'light' ? '#faf9fd' : '#0b0a10')
    }
    apply()
    if (theme !== 'system') return
    query.addEventListener('change', apply)
    return () => query.removeEventListener('change', apply)
  }, [theme])
}
