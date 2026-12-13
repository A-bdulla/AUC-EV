'use client'

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return <div style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', fontFamily: 'system-ui' }}>
    <div style={{ textAlign: 'center' }}><h2>Something went wrong</h2><p>Reload to continue where you left off.</p><button onClick={reset}>Reload</button></div>
  </div>
}
