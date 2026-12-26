import { useEffect, useRef } from 'react'
import type { GameApi } from '../game/runtime'
import { useStore } from './bind'

export function App({ game }: { game: GameApi }) {
  const container = useRef<HTMLDivElement>(null)
  const { mode, loading, error, issues } = useStore(game.hud)

  useEffect(() => game.mount(container.current!), [game])

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div ref={container} style={{ position: 'absolute', inset: 0 }} />
      {error ? (
        <div role="alert" style={{ ...overlay, cursor: 'default' }}>
          <span style={{ fontSize: 22 }}>Something went wrong</span>
          <span style={{ opacity: 0.8, maxWidth: 520, textAlign: 'center' }}>{error}</span>
          <button type="button" onClick={() => game.retry()} style={button}>
            Try again
          </button>
        </div>
      ) : loading ? (
        <div aria-live="polite" style={{ ...overlay, cursor: 'progress' }}>
          <span style={{ fontSize: 28, letterSpacing: 2 }}>AETHRA</span>
          <span style={{ opacity: 0.8 }}>{loading}</span>
        </div>
      ) : (
        mode !== 'explore' && (
          <button type="button" onClick={() => game.begin()} style={overlay}>
            <span style={{ fontSize: 28, letterSpacing: 2 }}>AETHRA</span>
            <span style={{ opacity: 0.8 }}>
              {mode === 'start' ? 'Movement & camera test — click to begin' : 'Paused — click to resume'}
            </span>
            <span style={{ opacity: 0.6, fontSize: 13 }}>
              WASD move · Shift run · Mouse look · C inspect view · Esc pause · ` dev panel
            </span>
          </button>
        )
      )}
      {import.meta.env.DEV && issues.length > 0 && (
        <ol style={issuePanel} aria-label="Level problems">
          {issues.map((line) => (
            <li key={line} style={{ color: line.startsWith('[error]') ? '#ff8a80' : '#ffd180' }}>
              {line}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

const overlay: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 12,
  border: 0,
  cursor: 'pointer',
  color: '#e8e4da',
  font: '16px Georgia, serif',
  background: 'rgba(10, 12, 18, 0.6)',
}

const button: React.CSSProperties = {
  font: '15px Georgia, serif',
  padding: '8px 18px',
  color: '#e8e4da',
  background: 'rgba(255,255,255,0.08)',
  border: '1px solid rgba(232,228,218,0.4)',
  cursor: 'pointer',
}

const issuePanel: React.CSSProperties = {
  position: 'absolute',
  left: 8,
  bottom: 8,
  maxWidth: '60%',
  maxHeight: '40%',
  overflow: 'auto',
  margin: 0,
  padding: '8px 8px 8px 28px',
  font: '11px/1.4 ui-monospace, monospace',
  background: 'rgba(10,12,16,0.85)',
  zIndex: 20,
}
