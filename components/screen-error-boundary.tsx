'use client'

import { Component, type ReactNode } from 'react'
import { RotateCcw, TriangleAlert } from 'lucide-react'

/** Keeps one broken screen from taking down the whole app; offers a retry instead. */
export class ScreenErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  componentDidUpdate(previous: { resetKey: string }) { if (previous.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }) }
  componentDidCatch(error: Error) { console.error('Screen error', error) }
  render() {
    if (!this.state.error) return this.props.children
    return <div className="empty-state screen-error" role="alert">
      <TriangleAlert size={26}/>
      <h2>This screen hit a problem</h2>
      <p>Your data is safe. Reload the screen to try again.</p>
      <button className="btn btn-primary" onClick={() => this.setState({ error: null })}><RotateCcw size={15}/> Reload screen</button>
    </div>
  }
}
