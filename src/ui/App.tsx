import { useEffect, useRef } from 'react'
import type { GameApi } from '../game/runtime'
import { useStore } from './bind'

export function App({ game }: { game: GameApi }) {
  const container = useRef<HTMLDivElement>(null)
  const { mode } = useStore(game.hud)

  useEffect(() => game.mount(container.current!), [game])

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div ref={container} style={{ position: 'absolute', inset: 0 }} />
      {mode !== 'explore' && (
        <button type="button" onClick={() => game.begin()} style={overlay}>
          <span style={{ fontSize: 28, letterSpacing: 2 }}>AETHRA</span>
          <span style={{ opacity: 0.8 }}>
            {mode === 'start' ? 'Movement & camera test — click to begin' : 'Paused — click to resume'}
          </span>
          <span style={{ opacity: 0.6, fontSize: 13 }}>
            WASD move · Shift run · Mouse look · C inspect view · Esc pause · ` dev panel
          </span>
        </button>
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
