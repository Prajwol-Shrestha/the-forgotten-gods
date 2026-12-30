import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { playIntro } from './cinematic/cinematic'
import { CameraRig } from './game/camera'
import { InteractionSystem } from './game/interaction'
import { LanternSystem } from './game/lantern'
import { SunSystem } from './game/sun'
import { installHeightFog } from './engine/heightFog'
import { PostPipeline } from './engine/post'
import { LookSystem } from './game/look'
import { AudioSystem, musicFor } from './game/audioSystem'
import { AudioEngine } from './engine/audio'
import { NotebookSystem, watchDiscoveries } from './game/investigation'
import { NpcSystem } from './game/dialogue'
import { EchoSystem } from './game/echo'
import { PuzzleSystem } from './game/puzzles'
import { CombatSystem } from './game/combat'
import { SettingsStore } from './game/settings'
import { cameraTuning } from './game/camera'
import { epilogue, epilogue2 } from './content/endings'
import { markLabels, markSources } from './content/resonance'
import type { ClueId } from './content/investigation'
import type { FactValues } from './game/facts'
import type { GameFacts } from './content/facts'
import { NAME_MARKERS, type NameMarker } from './content/investigation'
import { loadTraveller } from './game/character'
import { PlayerSystem } from './game/player'
import { Game } from './game/runtime'
import { Session } from './game/session'
import { AssetCache } from './engine/assets'
import { BINDINGS_KEY, parseBindings } from './engine/bindings'
import { App } from './ui/App'

// The game runtime is created outside React, so StrictMode can't create two loops.
installHeightFog() // before any material compiles
const game = new Game({ maxPixelRatio: 1, shadows: true })
const post = new PostPipeline(game.renderer, game.scene, game.camera)
game.post = post
const look = new LookSystem(game, post)
game.addSystem(look)
const saved = parseBindings(localStorage.getItem(BINDINGS_KEY))
game.input.bindings = saved.bindings
for (const w of saved.warnings) console.warn(`[settings] ${w}`)
let rig: CameraRig | null = null
const player = new PlayerSystem(game.input, () => rig?.yaw ?? 0, game.scene, game.camera)
rig = new CameraRig(game.camera, game.input, () => player.visual.position, () => player.controller)
game.addSystem(player)
game.addSystem(rig)
// First person (V): hide the body so the camera isn't inside the head.
rig.onBodyHidden = (hidden) => (player.visual.visible = !hidden)
const assets = new AssetCache()
const session = new Session(game, player, assets, localStorage, import.meta.env.DEV ? 'dev' : import.meta.env.MODE)
game.addSystem(session)
const npcs = new NpcSystem(game, session.facts, player, rig)
game.addSystem(npcs)
const puzzles = new PuzzleSystem(
  game,
  session.facts,
  player,
  (ending) => game.showEpilogue({ ending, ...epilogue(ending, session.facts.snapshot() as FactValues<GameFacts>) }),
  (zone, spawn) => void session.travel(zone, spawn),
  (ending) => game.showEpilogue({ ending, ...epilogue2(ending, session.facts.snapshot() as FactValues<GameFacts>) }),
)
game.addSystem(puzzles)
const interaction = new InteractionSystem(game, game.input, game.camera, player, rig, session.facts, npcs, (use) => puzzles.open(use))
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
lantern.alwaysShow = (layer) => session.facts.get('ending') === 'funeral' && session.facts.get(`name.${layer.replace(/_name\d+$/, '') as NameMarker}`)
game.addSystem(new NotebookSystem(game, game.input, player))
watchDiscoveries(session.events, (text) => game.notify(text))
game.addSystem(new SunSystem(() => player.visual.position))
// Echo: strain effects are render-only (canvas filter, vignette, muffled audio), scaled by the distortion setting.
const settings = new SettingsStore(localStorage)
const accessibility = settings.value
const echo = new EchoSystem(game, game.input, player, session.facts, (s) => {
  const k = Math.max(0, (s - 50) / 50) * accessibility.distortion
  game.renderer.domElement.style.filter = k > 0 ? `saturate(${1 - 0.7 * k}) blur(${(k * 1.2).toFixed(2)}px)` : ''
  audio.setMuffle(k * 0.8)
  game.setStrain(s * accessibility.distortion)
})
game.addSystem(echo)
// The relic grants Echo the first time it is inspected (cause left open, L-51).
// Household marks are noted when the clue that shows them is found.
session.events.on('fact:changed', ({ key, value }) => {
  const marks = key.startsWith('clue.') && value === true ? markSources[key.slice(5) as ClueId] : undefined
  for (const mk of marks ?? []) {
    if (session.facts.get(`mark.${mk}`)) continue
    session.facts.set(`mark.${mk}`, true, key)
    game.notify(`Household mark noted: ${markLabels[mk]}`)
  }
  if (key === 'clue.relic' && value === true && !session.facts.get('echo.granted')) {
    session.facts.set('echo.granted', true, 'relic')
    game.notify('The relic answers your touch. Hold Q to listen for echoes.')
  }
})
// Audio starts on the first click (browsers need a user gesture); resume() is idempotent.
const audio = new AudioEngine()
npcs.onSpeak = (npc) => audio.play(`voice.${npc}`)
for (const ev of ['pointerdown', 'keydown'] as const) window.addEventListener(ev, () => audio.resume(), { signal: game.signal })
const combat = new CombatSystem(game, game.input, player, session.facts, settings.value, audio)
game.addSystem(
  new AudioSystem(audio, player, {
    camera: game.camera,
    music: (zone) => musicFor(zone, echo.showing || combat.inDanger),
    echoShowing: () => echo.showing,
  }),
)
// Discovery and paper sounds.
session.events.on('fact:changed', ({ key, value }) => {
  if (key.startsWith('clue.') && value === true) audio.play('discovery')
})
let lastMode = game.hud.getSnapshot().mode
game.hud.subscribe(() => {
  const mode = game.hud.getSnapshot().mode
  audio.setDuck(mode === 'dialogue')
  if (mode !== lastMode && (mode === 'journal' || mode === 'board' || lastMode === 'journal' || lastMode === 'board')) audio.play('page')
  lastMode = mode
})
game.addSystem(combat)
const baseSensitivity = cameraTuning.sensitivity
settings.watch((s) => {
  cameraTuning.sensitivity = baseSensitivity * s.sensitivity
  cameraTuning.invertY = s.invertY
  for (const bus of ['master', 'ambience', 'sfx', 'music'] as const) audio.setVolume(bus, s[bus])
})

// The mannequin stands in until the traveller GLB loads; on failure it stays.
loadTraveller(`${import.meta.env.BASE_URL}assets/characters/traveller.glb`)
  .then((figure) => player.setFigure(figure))
  .catch((err: unknown) => console.error('[aethra] traveller.glb failed to load; keeping the mannequin.', err))

// Dev-only console handle for automated checks and measurements.
if (import.meta.env.DEV) {
  Object.assign(window, { __aethra: { game, player, rig, assets, session, interaction, lantern, audio, npcs, echo, puzzles, combat, settings, post, look } })
  void import('./dev/devTools').then((m) => m.installDevTools(game, player, rig!, session, assets))
  void import('./dev/devReload')
    .then((m) => m.installDevReload(session, assets, rig!))
    .then(async (resumed) => { if (!resumed) await session.enter('village') })
} else {
  void session.enter('village')
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App game={game} facts={session.facts} saves={session} talk={npcs} puzzles={puzzles} settings={settings} intro={(show) => playIntro(game, rig!, player, show)} />
  </StrictMode>,
)
