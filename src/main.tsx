import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { CameraRig } from './game/camera'
import { InteractionSystem } from './game/interaction'
import { LanternSystem } from './game/lantern'
import { SunSystem } from './game/sun'
import { AudioSystem } from './game/audioSystem'
import { AudioEngine } from './engine/audio'
import { NotebookSystem, watchDiscoveries } from './game/investigation'
import { NpcSystem } from './game/dialogue'
import { EchoSystem } from './game/echo'
import { NAME_MARKERS, type NameMarker } from './content/investigation'
import { loadTraveller } from './game/character'
import { PlayerSystem } from './game/player'
import { Game } from './game/runtime'
import { Session } from './game/session'
import { AssetCache } from './engine/assets'
import { BINDINGS_KEY, parseBindings } from './engine/bindings'
import { App } from './ui/App'

// The game runtime is created outside React, so StrictMode can't create two loops.
const game = new Game({ maxPixelRatio: 1, shadows: true })
const saved = parseBindings(localStorage.getItem(BINDINGS_KEY))
game.input.bindings = saved.bindings
for (const w of saved.warnings) console.warn(`[settings] ${w}`)
let rig: CameraRig | null = null
const player = new PlayerSystem(game.input, () => rig?.yaw ?? 0, game.scene, game.camera)
rig = new CameraRig(game.camera, game.input, () => player.visual.position, () => player.controller)
game.addSystem(player)
game.addSystem(rig)
const assets = new AssetCache()
const session = new Session(game, player, assets, localStorage, import.meta.env.DEV ? 'dev' : import.meta.env.MODE)
game.addSystem(session)
const npcs = new NpcSystem(game, session.facts, player, rig)
game.addSystem(npcs)
const interaction = new InteractionSystem(game, game.input, game.camera, player, rig, session.facts, npcs)
game.addSystem(interaction)
const lantern = new LanternSystem(game.scene, game.input, game.camera, player)
game.addSystem(lantern)
// Raking light: a clearly revealed worn name counts as recovered (ending C) and as a clue.
lantern.onReveal = (layer) => {
  const marker = layer.replace(/_name\d+$/, '') as NameMarker
  if (!NAME_MARKERS.includes(marker)) return
  session.facts.set(`name.${marker}`, true, 'lantern')
  session.facts.set('clue.lantern_names', true, 'lantern')
}
game.addSystem(new NotebookSystem(game, game.input, player))
watchDiscoveries(session.events, (text) => game.notify(text))
game.addSystem(new SunSystem(() => player.visual.position))
// Echo: strain effects are render-only (canvas filter, vignette, muffled audio), scaled by the distortion setting.
const accessibility = { distortion: 1 }
const echo = new EchoSystem(game, game.input, player, session.facts, (s) => {
  const k = Math.max(0, (s - 50) / 50) * accessibility.distortion
  game.renderer.domElement.style.filter = k > 0 ? `saturate(${1 - 0.7 * k}) blur(${(k * 1.2).toFixed(2)}px)` : ''
  audio.setMuffle(k * 0.8)
  game.setStrain(s * accessibility.distortion)
})
game.addSystem(echo)
// The relic grants Echo the first time it is inspected (cause left open, L-51).
session.events.on('fact:changed', ({ key, value }) => {
  if (key === 'clue.relic' && value === true && !session.facts.get('echo.granted')) {
    session.facts.set('echo.granted', true, 'relic')
    game.notify('The relic answers your touch. Hold Q to listen for echoes.')
  }
})
// Audio starts on the first click (browsers need a user gesture); resume() is idempotent.
const audio = new AudioEngine()
window.addEventListener('pointerdown', () => audio.resume(), { signal: game.signal })
game.addSystem(new AudioSystem(audio, player))

// The mannequin stands in until the traveller GLB loads; on failure it stays.
loadTraveller(`${import.meta.env.BASE_URL}assets/characters/traveller.glb`)
  .then((figure) => player.setFigure(figure))
  .catch((err: unknown) => console.error('[aethra] traveller.glb failed to load; keeping the mannequin.', err))

// Dev-only console handle for automated checks and measurements.
if (import.meta.env.DEV) {
  Object.assign(window, { __aethra: { game, player, rig, assets, session, interaction, lantern, audio, npcs } })
  void import('./dev/devTools').then((m) => m.installDevTools(game, player, rig!, session, assets))
  void import('./dev/devReload')
    .then((m) => m.installDevReload(session, assets, rig!))
    .then(async (resumed) => { if (!resumed) await session.enter('village') })
} else {
  void session.enter('village')
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App game={game} facts={session.facts} saves={session} talk={npcs} />
  </StrictMode>,
)
