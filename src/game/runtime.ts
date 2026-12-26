import { Color, Fog, Group, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { Disposer } from '../engine/disposer'
import { Input } from '../engine/input'
import type { CollisionWorld } from '../engine/collision'
import { Loop } from '../engine/loop'
import { applyPixelRatio, createRenderer, type RenderSettings } from '../engine/renderer'
import { createStore, type Store } from '../ui/store'

export type Mode = 'start' | 'explore' | 'paused'

export interface HudState {
  mode: Mode
}

/** Everything that belongs to one visit of one zone (architecture §22.1). */
export interface Zone {
  id: string
  root: Group
  disposer: Disposer
  collision: CollisionWorld
  spawn: Vector3
  /** Facing at spawn, radians around Y (0 = -Z). */
  spawnFacing: number
  fog?: Fog
}

export type ZoneBuilder = (disposer: Disposer) => Omit<Zone, 'disposer'>

/** Lifecycle contract every system implements (architecture §22.0). */
export interface System {
  readonly name: string
  enterZone?(zone: Zone): void
  /** Fixed 60 Hz simulation step. */
  update?(dt: number): void
  /** Once per displayed frame; alpha interpolates between simulation steps. */
  render?(alpha: number, frameTime: number): void
  exitZone?(zone: Zone): void
  dispose?(): void
}

/** The narrow surface React is allowed to see (architecture §22.4). */
export interface GameApi {
  hud: Store<HudState>
  /** Request pointer lock and start or resume play. Must be called from a user gesture. */
  begin(): void
  mount(container: HTMLElement): () => void
}

export class Game implements GameApi {
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(60, 1, 0.1, 400)
  readonly renderer: WebGLRenderer
  readonly input: Input
  readonly loop: Loop
  private readonly hudStore = createStore<HudState>({ mode: 'start' })
  readonly hud: Store<HudState> = this.hudStore
  /** App-lifetime resources (listeners, observers). */
  private readonly disposer = new Disposer()
  private readonly systems: System[] = []
  private container: HTMLElement | null = null
  zone: Zone | null = null

  constructor(readonly settings: RenderSettings) {
    this.renderer = createRenderer(settings)
    this.disposer.track(this.renderer)
    this.scene.background = new Color(0x9fb3c8)
    this.input = new Input(this.renderer.domElement, this.disposer.signal)
    this.loop = new Loop(
      (dt) => this.step(dt),
      (alpha, frameTime) => this.draw(alpha, frameTime),
    )
    const opts = { signal: this.disposer.signal }
    document.addEventListener('pointerlockchange', () => this.syncMode(), opts)
    document.addEventListener(
      'visibilitychange',
      () => (document.hidden ? this.loop.stop() : this.syncMode()),
      opts,
    )
  }

  addSystem(system: System): void {
    this.systems.push(system)
    if (this.zone) system.enterZone?.(this.zone)
  }

  enterZone(build: ZoneBuilder): Zone {
    this.exitZone()
    const disposer = new Disposer()
    const zone: Zone = { ...build(disposer), disposer }
    this.scene.add(zone.root)
    this.scene.fog = zone.fog ?? null
    this.zone = zone
    for (const s of this.systems) s.enterZone?.(zone)
    return zone
  }

  exitZone(): void {
    const zone = this.zone
    if (!zone) return
    for (let i = this.systems.length - 1; i >= 0; i--) this.systems[i]!.exitZone?.(zone)
    this.scene.remove(zone.root)
    this.scene.fog = null
    zone.disposer.dispose()
    this.zone = null
  }

  begin(): void {
    this.input.requestPointerLock()
  }

  mount(container: HTMLElement): () => void {
    const canvas = this.renderer.domElement
    container.appendChild(canvas)
    this.container = container
    const observer = new ResizeObserver(() => this.resize())
    observer.observe(container)
    this.resize()
    return () => {
      observer.disconnect()
      canvas.remove()
      this.container = null
    }
  }

  /** Re-applies size and pixel ratio (after a container or settings change). */
  resize(): void {
    if (!this.container) return
    const { clientWidth: w, clientHeight: h } = this.container
    applyPixelRatio(this.renderer, this.settings.maxPixelRatio)
    this.renderer.setSize(w, h)
    this.camera.aspect = w / Math.max(h, 1)
    this.camera.updateProjectionMatrix()
    this.draw(1, 0)
  }

  /** Aborted when the game is disposed; for app-lifetime listeners. */
  get signal(): AbortSignal {
    return this.disposer.signal
  }

  dispose(): void {
    this.loop.stop()
    this.exitZone()
    for (const s of this.systems) s.dispose?.()
    this.disposer.dispose()
  }

  private syncMode(): void {
    const locked = this.input.pointerLocked
    const mode: Mode = locked ? 'explore' : this.hud.getSnapshot().mode === 'start' ? 'start' : 'paused'
    this.hudStore.set({ mode })
    if (locked && !document.hidden) this.loop.start()
    else this.loop.stop()
  }

  private step(dt: number): void {
    for (const s of this.systems) s.update?.(dt)
  }

  private draw(alpha: number, frameTime: number): void {
    for (const s of this.systems) s.render?.(alpha, frameTime)
    this.renderer.render(this.scene, this.camera)
  }
}
