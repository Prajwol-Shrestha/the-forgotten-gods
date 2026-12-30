import GUI from 'lil-gui'
import { cameraTuning, type CameraRig } from '../game/camera'
import { movementTuning } from '../game/controller'
import type { PlayerSystem } from '../game/player'
import type { Game, System, Zone } from '../game/runtime'
import type { Session } from '../game/session'
import type { AssetCache } from '../engine/assets'
import { leakCheck } from './leakCheck'
import { audioTuning, type AudioEngine } from '../engine/audio'
import { zones, type ZoneId } from '../content/zones'

/**
 * Dev-only tuning panel + perf overlay (` toggles both). Loaded via dynamic
 * import under import.meta.env.DEV, so neither lil-gui nor this file ships.
 * The overlay is plain DOM updated twice a second, not React.
 */
export function installDevTools(game: Game, player: PlayerSystem, rig: CameraRig, session: Session, assets: AssetCache): void {
  const gui = new GUI({ title: 'Aethra dev (`)' })
  // Look A/B (D-54 B1): post chain on/off, SMAA, vignette, grain, exposure, fog.
  const post = (game as unknown as { post?: { settings: Record<string, number | boolean> } }).post
  if (post) {
    const look = gui.addFolder('Look (B1)')
    look.add(post.settings, 'enabled').name('post-processing')
    look.add(post.settings, 'aa').name('SMAA')
    look.add(post.settings, 'vignette', 0, 0.8, 0.01)
    look.add(post.settings, 'grain', 0, 0.1, 0.005)
    look.add(game.renderer, 'toneMappingExposure', 0.3, 2.5, 0.01).name('exposure')
    look.close()
  }
  // Visual benchmark (VISUAL_FIDELITY_REVIEW §9): __bench.run() → table of GPU ms per fixed shot.
  void import('./benchmark').then((b) =>
    Object.assign(window, {
      __bench: {
        shots: b.SHOTS,
        go: (id: keyof typeof b.SHOTS) => b.goTo(game, player, rig, id),
        measure: (label = 'view') => b.measure(game, label),
        snap: (name: string) => b.snapshot(game, name),
        portrait: (target: Parameters<typeof b.portrait>[2], name: string, yaw?: number, dist?: number, height?: number) => b.portrait(game, rig, target, name, yaw, dist, height),
        run: (opts?: { label?: string; upload?: string }) => b.runBenchmark(game, player, rig, async (z) => void (await session.enter(z as never)), opts),
      },
    }),
  )
  const signal = game.signal

  const move = gui.addFolder('Movement')
  move.add(movementTuning, 'walkSpeed', 0.5, 4, 0.05)
  move.add(movementTuning, 'runSpeed', 1, 8, 0.05)
  move.add(movementTuning, 'acceleration', 1, 40, 0.5)
  move.add(movementTuning, 'deceleration', 1, 40, 0.5)
  move.add(movementTuning, 'turnRate', 1, 30, 0.5)
  move.add(movementTuning, 'turnSlowdown', 0, 1, 0.05)
  move.add(movementTuning, 'gravity', 5, 40, 0.5)
  move.add(movementTuning, 'stepHeight', 0, 0.6, 0.01)
  move.add(movementTuning, 'maxSlopeDeg', 10, 60, 1)
  move.add(movementTuning, 'snapDistance', 0, 1, 0.01)

  const cam = gui.addFolder('Camera')
  cam.add(cameraTuning, 'sensitivity', 0.0005, 0.006, 0.0001)
  cam.add(cameraTuning, 'invertY')
  cam.add(cameraTuning, 'minPitchDeg', -80, 0, 1)
  cam.add(cameraTuning, 'maxPitchDeg', 0, 85, 1)
  cam.add(cameraTuning, 'pivotHeight', 0.8, 2.2, 0.01)
  cam.add(cameraTuning, 'followRate', 2, 40, 0.5)
  cam.add(cameraTuning, 'recoverRate', 0.5, 20, 0.5)
  cam.add(cameraTuning, 'wallMargin', 0, 0.6, 0.01)
  cam.add(cameraTuning, 'blendRate', 0.5, 15, 0.5)
  const runF = cam.addFolder('run')
  runF.add(cameraTuning.run, 'distance', 0, 2, 0.05)
  runF.add(cameraTuning.run, 'fov', 0, 20, 0.5)
  runF.close()
  const inF = cam.addFolder('interior')
  inF.add(cameraTuning.interior, 'distance', 0.8, 5, 0.05)
  inF.add(cameraTuning.interior, 'shoulder', -1, 1, 0.01)
  inF.add(cameraTuning.interior, 'pivotHeight', 0.8, 2, 0.01)
  inF.add(cameraTuning.interior, 'fov', 0, 25, 0.5)
  inF.add(cameraTuning.interior, 'probe', 1, 6, 0.1)
  inF.close()
  for (const mode of ['explore', 'inspect'] as const) {
    const f = cam.addFolder(mode)
    f.add(cameraTuning.modes[mode], 'distance', 0.8, 8, 0.05)
    f.add(cameraTuning.modes[mode], 'shoulder', -1, 1, 0.01)
    f.add(cameraTuning.modes[mode], 'fov', 30, 90, 1)
    f.close()
  }

  const render = { maxPixelRatio: game.settings.maxPixelRatio, shadows: game.settings.shadows }
  const rf = gui.addFolder('Render')
  rf.add(render, 'maxPixelRatio', [0.5, 0.75, 1, 1.5, 2]).onChange((v: number) => {
    game.settings.maxPixelRatio = v
    game.resize()
  })
  rf.add(render, 'shadows').onChange((v: boolean) => {
    game.renderer.shadowMap.enabled = v
    game.scene.traverse((o) => {
      const m = (o as { material?: { needsUpdate: boolean } }).material
      if (m) m.needsUpdate = true
    })
  })

  // Teleports come from the zone's SPAWN_ hooks; rebuilt on each zone entry.
  let tp = gui.addFolder('Teleport')
  const buildTeleports = (zone: Zone) => {
    tp.destroy()
    tp = gui.addFolder('Teleport')
    for (const [name, s] of zone.spawns) {
      tp.add({ [name]: () => {
        player.controller?.teleport(s.position.clone().setY(s.position.y + 0.3), s.facing)
        rig.yaw = s.facing
      } }, name)
    }
  }
  const audio = (window as unknown as { __aethra?: { audio?: AudioEngine } }).__aethra?.audio
  if (audio) {
    const af = gui.addFolder('Audio')
    const vols = { ...audioTuning.volumes }
    for (const bus of ['master', 'ambience', 'sfx', 'music'] as const) af.add(vols, bus, 0, 1, 0.01).onChange((v: number) => audio.setVolume(bus, v))
    af.close()
  }
  const zf = gui.addFolder('Zones')
  for (const id of Object.keys(zones) as ZoneId[]) zf.add({ [id]: () => session.enter(id) }, id)
  zf.close()
  const inv = gui.addFolder('Investigation')
  const setAll = (prefix: string, value: boolean) => {
    for (const k of Object.keys(session.facts.registry)) if (k.startsWith(prefix)) session.facts.set(k as never, value as never, 'dev')
  }
  inv.add({ allClues: () => setAll('clue.', true) }, 'allClues').name('find all clues')
  inv.add({ allNames: () => setAll('name.', true) }, 'allNames').name('recover all names')
  inv.add({ reset: () => { setAll('clue.', false); setAll('conclusion.', false); setAll('name.', false); session.facts.set('board.failed', 0, 'dev') } }, 'reset').name('reset investigation')
  inv.close()
  const sf = gui.addFolder('Session')
  sf.add({ 'save (auto slot)': () => session.save('auto') }, 'save (auto slot)')
  sf.add({ 'load (auto slot)': () => session.load('auto').then((w) => w.forEach((x) => console.warn('[save]', x)), (e: Error) => alert(e.message)) }, 'load (auto slot)')
  sf.add({ 'leak check ×5': () => leakCheck(game, session, assets).then((r) => console.log('[leak-check]', r)) }, 'leak check ×5')
  sf.close()
  move.close()
  cam.close()

  // Perf overlay.
  const el = document.createElement('pre')
  el.style.cssText =
    'position:fixed;left:8px;top:8px;margin:0;padding:6px 8px;font:11px/1.35 ui-monospace,monospace;' +
    'color:#e8e4da;background:rgba(10,12,16,.72);pointer-events:none;z-index:10;white-space:pre'
  document.body.appendChild(el)

  const frames: number[] = []
  const cpu: number[] = []
  let shown = true
  let nextReport = 0
  const overlay: System = {
    name: 'dev-overlay',
    enterZone: buildTeleports,
    render: (_alpha, frameTime) => {
      frames.push(frameTime * 1000)
      cpu.push(game.loop.lastCpuMs)
      const now = performance.now()
      if (now < nextReport) return
      nextReport = now + 500
      const sorted = [...frames].sort((a, b) => a - b)
      const avg = frames.reduce((a, b) => a + b, 0) / Math.max(1, frames.length)
      const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0
      const cpuAvg = cpu.reduce((a, b) => a + b, 0) / Math.max(1, cpu.length)
      const info = game.renderer.info
      const c = player.controller
      const heap = (performance as { memory?: { usedJSHeapSize: number } }).memory
      el.textContent = [
        `fps ${(1000 / avg).toFixed(0)}  frame ${avg.toFixed(1)} ms  p95 ${p95.toFixed(1)}  worst ${(sorted.at(-1) ?? 0).toFixed(1)}`,
        `cpu ${cpuAvg.toFixed(2)} ms  steps/frame ${game.loop.lastSteps}  dropped backlogs ${game.loop.clock.droppedBacklogs}`,
        `draws ${info.render.calls}  tris ${info.render.triangles}  geo ${info.memory.geometries}  tex ${info.memory.textures}`,
        `px ratio ${game.renderer.getPixelRatio()}  size ${game.renderer.domElement.width}x${game.renderer.domElement.height}`,
        heap ? `heap ${(heap.usedJSHeapSize / 1048576).toFixed(1)} MB` : '',
        c ? `pos ${c.position.x.toFixed(2)} ${c.position.y.toFixed(2)} ${c.position.z.toFixed(2)}  ${c.grounded ? 'grounded' : 'air'}  ${c.speed.toFixed(2)} m/s  cam ${rig.mode}` : '',
      ].filter(Boolean).join('\n')
      frames.length = 0
      cpu.length = 0
    },
    dispose: () => {
      el.remove()
      gui.destroy()
    },
  }
  game.addSystem(overlay)

  const setShown = (v: boolean) => {
    shown = v
    el.style.display = v ? '' : 'none'
    gui.show(v)
  }
  window.addEventListener('keydown', (e) => e.code === 'Backquote' && setShown(!shown), { signal })
}
