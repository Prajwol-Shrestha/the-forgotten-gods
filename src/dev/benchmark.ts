import { Vector2, type Vector3 } from 'three'
import type { CameraRig } from '../game/camera'
import type { PlayerSystem } from '../game/player'
import type { Game } from '../game/runtime'

/** Fixed review shots (visual benchmark, VISUAL_FIDELITY_REVIEW §9): same views before/after every stage. */
export const SHOTS = {
  village: { zone: 'village', at: [8, 0.1, -4], yaw: Math.PI * 1.15, pitch: 0.05 },
  street: { zone: 'village', at: [4, 0.1, 2], yaw: Math.PI * 0.85, pitch: 0.08 },
  forest: { zone: 'village', at: [-36, 0.05, 36], yaw: Math.PI * 0.75, pitch: 0.1 },
  mound: { zone: 'village', at: [-30, 6.2, -40], yaw: Math.PI * 0.25, pitch: 0.12 },
  hall: { zone: 'village', at: [-6.5, 0.2, -16.2], yaw: -Math.PI / 2, pitch: 0.05 },
  road: { zone: 'village', at: [-6, 0.1, 6], yaw: 0.75 * Math.PI, pitch: 0.22 },
} as const
export type ShotId = keyof typeof SHOTS

export interface FrameReport {
  shot: string
  /** Median GPU ms. */
  gpuMs: number | null
  /** 10th-percentile GPU ms: steadier under background GPU load (other apps, the browser UI). */
  gpuP10: number | null
  cpuMs: number
  calls: number
  triangles: number
  textures: number
  geometries: number
  programs: number
  width: number
  height: number
}

const frame = () => new Promise((r) => requestAnimationFrame(r))

/**
 * Times `frames` renders of the current view: GPU time from EXT_disjoint_timer_query_webgl2
 * (median), CPU submit time from performance.now(). Dev only.
 */
export async function measure(game: Game, shot: string, frames = 60): Promise<FrameReport> {
  const gl = game.renderer.getContext() as WebGL2RenderingContext
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null
  const queries: WebGLQuery[] = []
  const cpu: number[] = []
  for (let i = 0; i < frames; i++) {
    const q = ext ? gl.createQuery() : null
    if (q && ext) gl.beginQuery(ext.TIME_ELAPSED_EXT, q)
    const t0 = performance.now()
    game.renderOnce()
    cpu.push(performance.now() - t0)
    if (q && ext) {
      gl.endQuery(ext.TIME_ELAPSED_EXT)
      queries.push(q)
    }
    await frame()
  }
  const gpu: number[] = []
  for (let tries = 0; tries < 120 && queries.length; tries++) {
    await frame()
    for (let i = queries.length - 1; i >= 0; i--) {
      const q = queries[i]!
      if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) {
        if (!gl.getParameter(ext!.GPU_DISJOINT_EXT)) gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6)
        gl.deleteQuery(q)
        queries.splice(i, 1)
      }
    }
  }
  const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1]! : null)
  const p10 = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length * 0.1)]! : null)
  // Count the whole frame (post passes reset info per render call otherwise).
  const info = game.renderer.info
  info.autoReset = false
  info.reset()
  game.renderOnce()
  info.autoReset = true
  const size = game.renderer.getDrawingBufferSize(new Vector2())
  return {
    shot,
    gpuMs: median(gpu) === null ? null : Math.round(median(gpu)! * 100) / 100,
    gpuP10: p10(gpu) === null ? null : Math.round(p10(gpu)! * 100) / 100,
    cpuMs: Math.round(median(cpu)! * 100) / 100,
    calls: info.render.calls,
    triangles: info.render.triangles,
    textures: info.memory.textures,
    geometries: info.memory.geometries,
    programs: info.programs?.length ?? 0,
    width: size.x,
    height: size.y,
  }
}

/** Benchmark resolution: fixed, so results don't depend on the window (provisional Medium, PERFORMANCE_STRATEGY §1). */
export const BENCH_SIZE = { width: 1440, height: 900 }

/**
 * Visits every shot at BENCH_SIZE, waits for the view to settle, measures, and
 * (if `upload` is given) POSTs a JPEG of each shot there as `<label>-<shot>.jpg`.
 */
export async function runBenchmark(
  game: Game,
  player: PlayerSystem,
  rig: CameraRig,
  travel: (zone: string) => Promise<void>,
  opts: { label?: string; upload?: string } = {},
): Promise<FrameReport[]> {
  const r = game.renderer
  const cam = game.camera
  const prev = r.getSize(new Vector2())
  const prevRatio = r.getPixelRatio()
  const resize = (w: number, h: number) => {
    r.setPixelRatio(1)
    r.setSize(w, h, false)
    cam.aspect = w / h
    cam.updateProjectionMatrix()
  }
  const out: FrameReport[] = []
  try {
    for (const [id, s] of Object.entries(SHOTS)) {
      if (game.zone?.id !== s.zone) await travel(s.zone)
      resize(BENCH_SIZE.width, BENCH_SIZE.height)
      goTo(game, player, rig, id as ShotId)
      for (let i = 0; i < 90; i++) {
        game.renderOnce() // camera ease + texture uploads, at bench size
        await frame()
      }
      out.push(await measure(game, id))
      if (opts.upload) {
        game.renderOnce()
        const c = document.createElement('canvas')
        c.width = BENCH_SIZE.width
        c.height = BENCH_SIZE.height
        c.getContext('2d')!.drawImage(r.domElement, 0, 0)
        const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.9))
        if (blob) await fetch(`${opts.upload}/${opts.label ?? 'shot'}-${id}.jpg`, { method: 'POST', body: blob })
      }
    }
  } finally {
    r.setPixelRatio(prevRatio)
    resize(prev.x, prev.y)
    r.setPixelRatio(prevRatio)
  }
  return out
}

export function goTo(game: Game, player: PlayerSystem, rig: CameraRig, id: ShotId): void {
  const s = SHOTS[id]
  const V = game.camera.position.constructor as new (x: number, y: number, z: number) => Vector3
  player.controller?.teleport(new V(s.at[0], s.at[1], s.at[2]), s.yaw)
  rig.yaw = s.yaw
  rig.pitch = s.pitch
}

/**
 * Dev capture helper (works with the window hidden, where rAF is throttled): renders the
 * current state once at `size` and POSTs a JPEG to `upload/<name>`. Steps systems manually.
 */
export async function snapshot(game: Game, name: string, upload = 'http://127.0.0.1:8765', size = BENCH_SIZE): Promise<void> {
  const r = game.renderer
  const cam = game.camera
  const prev = r.getSize(new Vector2())
  const ratio = r.getPixelRatio()
  r.setPixelRatio(1)
  r.setSize(size.width, size.height, false)
  cam.aspect = size.width / size.height
  cam.updateProjectionMatrix()
  game.renderOnce()
  const blob = await new Promise<Blob | null>((res) => r.domElement.toBlob(res, 'image/jpeg', 0.88))
  r.setPixelRatio(ratio)
  r.setSize(prev.x, prev.y, false)
  cam.aspect = prev.x / prev.y
  cam.updateProjectionMatrix()
  if (blob) await fetch(`${upload}/${name}`, { method: 'POST', body: blob })
}

/**
 * Dev: frames an object (player figure or NPC root) from `yaw` (world radians, 0 = from +Z)
 * and snaps it. Steps the game first so animation settles; the camera rig is bypassed.
 */
export async function portrait(game: Game, rig: CameraRig, target: { getWorldPosition(v: Vector3): Vector3 }, name: string, yaw = 0, dist = 2.4, height = 1.25): Promise<void> {
  const step = (game as unknown as { step(dt: number): void }).step.bind(game)
  for (let i = 0; i < 30; i++) step(1 / 60)
  const V = game.camera.position.constructor as new (x?: number, y?: number, z?: number) => Vector3
  const p = target.getWorldPosition(new V())
  p.y += height
  const cam = game.camera
  const r = rig as unknown as { render: (...a: unknown[]) => void }
  const keep = r.render
  r.render = () => {
    cam.position.set(p.x + Math.sin(yaw) * dist, p.y + 0.1, p.z + Math.cos(yaw) * dist)
    cam.lookAt(p)
  }
  try {
    await snapshot(game, name)
  } finally {
    r.render = keep
  }
}
