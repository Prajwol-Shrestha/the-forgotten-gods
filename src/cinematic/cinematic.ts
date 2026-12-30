import { CatmullRomCurve3, Vector3 } from 'three'
import type { CameraRig } from '../game/camera'
import type { PlayerSystem } from '../game/player'
import type { Game } from '../game/runtime'

/**
 * Opening (new game only): one slow camera flight over Morhal through the game's own render
 * path (tone mapping, grade, fog, ambience), with four lines of text, ending behind the
 * traveller on the road. Skippable at any time (Space, Enter, click).
 *
 * Lore: says only what the player could know arriving (GDD §17.3 waystation letter); nothing
 * about the gods, the Hollow or the Sundering; the traveller is ordinary (D-05).
 */
export const INTRO_LINES = [
  'Nythvale. The far north, in the last weeks of winter.',
  'A letter has travelled a month along the lake road, addressed to someone in a village called Morhal.',
  'At the waystation, no one could say who it was for.',
  'You are only a traveller. But someone should ask.',
] as const

/** Camera path over the village (world positions); the last shot looks at the traveller wherever they stand. */
const PATH: { pos: [number, number, number]; look: [number, number, number] }[] = [
  { pos: [72, 26, -72], look: [12, 0, -12] }, // far over the frozen lake
  { pos: [38, 14, -32], look: [-4, 2, -10] }, // along the shore toward the roofs
  { pos: [2, 9, -6], look: [-28, 4, -38] }, // over the square, the burial mound beyond
  { pos: [-14, 12, 12], look: [-34, 1.5, 34] }, // out over the road
  { pos: [-30, 7, 27], look: [-36, 1.4, 36] }, // down onto the traveller
]
const DURATION = 26
const LINE_AT = [1.5, 7.5, 13.5, 19] // seconds; each line stays until the next (last until the end)

const ease = (t: number) => t * t * (3 - 2 * t)

/** Plays the intro; resolves when it ends or is skipped. The game loop keeps running. */
export function playIntro(game: Game, rig: CameraRig, player: PlayerSystem, showLine: (line: string | null) => void): Promise<void> {
  const cam = game.camera
  const r = rig as unknown as { render: (alpha: number, frameTime: number) => void }
  const keep = r.render
  // Ends looking down at the traveller, then cuts to the play camera.
  const endLook = new Vector3()
  player.visual.getWorldPosition(endLook).y += 1.4
  const pos = new CatmullRomCurve3(PATH.map((p) => new Vector3(...p.pos)), false, 'centripetal')
  const look = new CatmullRomCurve3([...PATH.slice(0, -1).map((p) => new Vector3(...p.look)), endLook], false, 'centripetal')
  const _p = new Vector3()
  const _l = new Vector3()
  player.frozen = true
  let t = 0
  let line = -1

  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      r.render = keep
      player.frozen = false
      showLine(null)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', finish)
      resolve()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') finish()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', finish)
    r.render = (_alpha, frameTime) => {
      t += Math.min(frameTime, 0.1)
      // Leaving play (Esc releases the pointer, a panel opens) ends the intro too.
      const mode = game.hud.getSnapshot().mode
      if (t >= DURATION || (mode !== 'explore' && mode !== 'start')) return void (finish(), keep.call(rig, _alpha, frameTime))
      const u = ease(Math.min(1, t / DURATION))
      cam.position.copy(pos.getPointAt(u, _p))
      cam.lookAt(look.getPointAt(u, _l))
      const next = LINE_AT.filter((s) => t >= s).length - 1
      if (next !== line) showLine(INTRO_LINES[(line = next)] ?? null)
    }
  })
}
