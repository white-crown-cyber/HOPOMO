// Studio opens behind its intro. The editor's code is fetched only now, so on a slow phone or
// connection the intro turns into the waiting animation, and on a fast one it opens right away.
import { Component, lazy, Suspense, useState, type ReactNode } from 'react'
import { StudioIntro } from './intro/StudioIntro'

const EditorLayout = lazy(() => import('./ui/EditorLayout/EditorLayout'))

class LoadGuard extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onFail() }
  render() { return this.state.failed ? null : this.props.children }
}

export default function EditorPage() {
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  return (
    <StudioIntro ready={ready} error={failed ? 'Studio could not load. Check your connection.' : undefined}
      onRetry={() => window.location.reload()}>
      <LoadGuard onFail={() => setFailed(true)}>
        <Suspense fallback={null}>
          <EditorLayout onReady={() => setReady(true)} />
        </Suspense>
      </LoadGuard>
    </StudioIntro>
  )
}
