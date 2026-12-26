import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { buildTestCourse } from './content/testCourse'
import { PlayerSystem } from './game/player'
import { Game } from './game/runtime'
import { App } from './ui/App'

// The game runtime is created outside React, so StrictMode can't create two loops.
const game = new Game({ maxPixelRatio: 1, shadows: true })
const player = new PlayerSystem(game.input, () => 0, game.scene)
game.addSystem(player)
game.addSystem({
  // Temporary fixed follow view until the camera rig lands.
  name: 'temp-camera',
  render: () => {
    game.camera.position.set(player.renderPosition.x, player.renderPosition.y + 3, player.renderPosition.z + 6)
    game.camera.lookAt(player.renderPosition.x, player.renderPosition.y + 1.2, player.renderPosition.z)
  },
})
game.enterZone(buildTestCourse)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App game={game} />
  </StrictMode>,
)
