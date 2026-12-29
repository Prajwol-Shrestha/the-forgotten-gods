import type { UseKind } from './puzzles'
import type { DialogueView } from './dialogue'
import { Box3, Color, Fog, Group, PerspectiveCamera, Scene, Vector3, WebGLRenderer, type DirectionalLight, type Mesh } from 'three'
import { Disposer } from '../engine/disposer'
import { Input } from '../engine/input'
import type { CollisionWorld } from '../engine/collision'
import { Loop } from '../engine/loop'
import { applyPixelRatio, createRenderer, type RenderSettings } from '../engine/renderer'
import { createStore, type Store } from '../ui/store'

export type Mode = 'start' | 'explore' | 'paused' | Panel
/** Notebook panels: the game pauses and the mouse is freed while one is open. */
export type Panel = 'journal' | 'board' | 'dialogue' | 'puzzle' | 'epilogue'

export interface HudState {
  mode: Mode
  /** Non-null while a zone loads (loading screen). */
  loading: string | null
  /** Non-null when loading failed (error screen with retry, §22.6). */
  error: string | null
  /** Level validation problems for the dev panel (formatted). */
  issues: string[]
  /** Interaction prompt for the focused interactable, e.g. { verb: 'Inspect', label: 'portrait' }. */
  prompt: { verb: string; label: string; key: string } | null
  /** Open inspect caption or document; the traveller is frozen while set. */
  panel: { kind: 'inspect' | 'read'; title: string; text: string } | null
  /** Latest discovery notification; `id` changes per notice so repeats re-show. */
  notice: { text: string; id: number } | null
  /** Open conversation (dialogue mode). */
  dialogue: DialogueView | null
  /** Latest NPC bark subtitle. */
  bark: { text: string; id: number } | null
  /** Resonance strain 0..100, rounded (render/UI effects only). */
  strain: number
  /** Open puzzle or ending action. */
  puzzle: UseKind | null
  /** Health and stamina 0..1, shown only in danger. */
  vitals: { health: number; stamina: number } | null
  /** Shown after an ending is carried out. */
  epilogue: { ending: string; title: string; paragraphs: string[] } | null
}

/** An INT_ anchor bound to content (architecture §7). */
export interface InteractableAnchor {
  id: string
  /** World position the prompt and inspect camera aim at. */
  position: Vector3
}

export interface SpawnPoint {
  position: Vector3
  facing: number
}

/** A CAM_ volume: while the pivot is inside, the camera uses `profile`. */
/** A TRIG_ volume. With `zone`, it is a door to that zone's `spawn`. */
export interface Trigger {
  id: string
  box: Box3
  zone?: string
  spawn?: string
  /** Ambience bed while inside (audio). */
  ambience?: string
}

export interface CameraVolume {
  id: string
  box: Box3
  profile: string
}

/** A LIGHT_ anchor (e.g. the hearth of a longhouse): warm light and fire audio source. */
export interface LightAnchor {
  id: string
  position: Vector3
  kind: string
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
  /** Named SPAWN_ points (including 'default'). */
  spawns: Map<string, SpawnPoint>
  cameraVolumes: CameraVolume[]
  lights: LightAnchor[]
  triggers: Trigger[]
  interactables: InteractableAnchor[]
  /** RAKE meshes: detail revealed only by the raised lantern. */
  rakeLayers: Mesh[]
  /** Outdoor sun; positioned each frame by SunSystem. */
  sun?: DirectionalLight
  fog?: Fog
  background?: Color
}

export type ZoneBuilder = (disposer: Disposer) => Omit<Zone, 'disposer'> | Promise<Omit<Zone, 'disposer'>>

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
  openPanel(panel: Panel): void
  closePanel(): void
  showEpilogue(epilogue: HudState['epilogue']): void
  /** Retry the last zone load after an error. */
  retry(): void
  mount(container: HTMLElement): () => void
}

export class Game implements GameApi {
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(60, 1, 0.1, 400)
  readonly renderer: WebGLRenderer
  readonly input: Input
  readonly loop: Loop
  private readonly hudStore = createStore<HudState>({ mode: 'start', loading: null, error: null, issues: [], prompt: null, panel: null, notice: null, dialogue: null, bark: null, strain: 0, puzzle: null, epilogue: null, vitals: null })
  private uiPanel: Panel | null = null
  private noticeId = 0
  readonly hud: Store<HudState> = this.hudStore
  /** App-lifetime resources (listeners, observers). */
  private readonly disposer = new Disposer()
  private readonly systems: System[] = []
  private container: HTMLElement | null = null
  zone: Zone | null = null
  private zoneToken = 0
  private lastBuild: ZoneBuilder | null = null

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

  /**
   * Exits the current zone, builds the next (possibly async) and enters it.
   * A newer call supersedes an older one still loading. Failures show the
   * error screen; nothing half-built is left behind.
   */
  async enterZone(build: ZoneBuilder): Promise<Zone | null> {
    const token = ++this.zoneToken
    this.lastBuild = build
    this.exitZone()
    this.hudStore.set({ loading: 'Loading…', error: null, issues: [] })
    const disposer = new Disposer()
    try {
      const parts = await build(disposer)
      if (token !== this.zoneToken) {
        disposer.dispose()
        return null
      }
      const zone: Zone = { ...parts, disposer }
      this.scene.add(zone.root)
      this.scene.fog = zone.fog ?? null
      if (zone.background) this.scene.background = zone.background
      this.zone = zone
      for (const s of this.systems) s.enterZone?.(zone)
      this.hudStore.set({ loading: null })
      this.draw(1, 0)
      return zone
    } catch (err) {
      disposer.dispose()
      console.error('[aethra] zone failed to load', err)
      if (token === this.zoneToken) {
        const detail = err instanceof Error ? err.message : String(err)
        this.hudStore.set({ loading: null, error: `This area couldn't be loaded. ${detail}` })
      }
      return null
    }
  }

  /** Level problems found while binding (shown in the dev panel). */
  /** Interaction UI state (prompt, inspect caption, document). */
  setInteraction(next: Partial<Pick<HudState, 'prompt' | 'panel'>>): void {
    this.hudStore.set(next)
  }

  reportIssues(lines: string[]): void {
    this.hudStore.set({ issues: lines })
  }

  retry(): void {
    if (this.lastBuild) void this.enterZone(this.lastBuild)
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

  /** Opens the journal or board: frees the mouse; play pauses behind it. */
  openPanel(panel: Panel): void {
    this.uiPanel = panel
    this.hudStore.set({ mode: panel })
    document.exitPointerLock()
  }

  /** Closes the notebook and resumes play (needs a user gesture; falls back to the pause screen). */
  closePanel(): void {
    this.uiPanel = null
    this.input.endFrame() // drop keys pressed while the notebook had the keyboard
    this.hudStore.set({ mode: 'paused' })
    this.input.requestPointerLock()
  }

  setDialogue(dialogue: DialogueView | null): void {
    this.hudStore.set({ dialogue })
  }

  showEpilogue(epilogue: HudState['epilogue']): void {
    this.hudStore.set({ epilogue })
    if (epilogue) this.openPanel('epilogue')
  }

  setVitals(vitals: HudState['vitals']): void {
    const v = this.hud.getSnapshot().vitals
    const q = (n: number) => Math.round(n * 50)
    if (vitals === v || (vitals && v && q(vitals.health) === q(v.health) && q(vitals.stamina) === q(v.stamina))) return
    this.hudStore.set({ vitals })
  }

  setPuzzle(puzzle: UseKind | null): void {
    this.hudStore.set({ puzzle })
  }

  setStrain(strain: number): void {
    const s = Math.round(strain)
    if (s !== this.hud.getSnapshot().strain) this.hudStore.set({ strain: s })
  }

  bark(text: string): void {
    this.hudStore.set({ bark: { text, id: ++this.noticeId } })
  }

  notify(text: string): void {
    this.hudStore.set({ notice: { text, id: ++this.noticeId } })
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
    const mode: Mode = locked ? 'explore' : (this.uiPanel ?? (this.hud.getSnapshot().mode === 'start' ? 'start' : 'paused'))
    this.hudStore.set({ mode })
    // Dialogue keeps the world running (camera framing, idle NPCs); notebook panels pause it.
    if ((locked || this.uiPanel === 'dialogue') && !document.hidden) this.loop.start()
    else this.loop.stop()
  }

  private step(dt: number): void {
    for (const s of this.systems) s.update?.(dt)
  }

  /** One full frame (systems + render), for dev benchmarks. */
  renderOnce(): void {
    for (const s of this.systems) s.render?.(1, 1 / 60)
    this.present()
  }

  /** Post-processing (D-54 B1); without it the scene renders straight to the screen. */
  post: { render(time: number): void } | null = null
  private presentTime = 0

  /** Puts the scene on screen. */
  private present(): void {
    this.presentTime += 1 / 60
    if (this.post) this.post.render(this.presentTime)
    else this.renderer.render(this.scene, this.camera)
  }

  private draw(alpha: number, frameTime: number): void {
    for (const s of this.systems) s.render?.(alpha, frameTime)
    this.present()
    // Drop unconsumed presses only once a simulation step has had the chance to read them
    // (at 120 Hz, half the frames run no step).
    if (this.loop.lastSteps > 0) this.input.endFrame()
    this.input.pollGamepad() // read after the drop, so new pad presses reach the next frame's steps
  }
}
