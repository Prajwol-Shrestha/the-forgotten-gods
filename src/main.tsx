import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Game } from './game/runtime'
import { App } from './ui/App'

// The game runtime is created outside React, so StrictMode can't create two loops.
const game = new Game({ maxPixelRatio: 1, shadows: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App game={game} />
  </StrictMode>,
)
