import { DEFAULT_BINDINGS, type Action, type Bindings } from './bindings'

/**
 * Keyboard + mouse → actions (rebindable via `bindings`). Mouse movement accumulates while pointer lock is
 * active and is consumed once per rendered frame by the camera.
 */
export class Input {
  private readonly keys = new Set<string>()
  private readonly pressed = new Set<string>()
  private lookX = 0
  private lookY = 0
  /** False while a UI panel owns the keyboard. */
  enabled = true
  bindings: Bindings = DEFAULT_BINDINGS

  constructor(private readonly canvas: HTMLCanvasElement, signal: AbortSignal) {
    const opts = { signal }
    window.addEventListener(
      'keydown',
      (e) => {
        if (!e.repeat) this.pressed.add(e.code)
        this.keys.add(e.code)
      },
      opts,
    )
    window.addEventListener('keyup', (e) => this.keys.delete(e.code), opts)
    // Mouse buttons bind like keys ("Mouse0" left, "Mouse2" right), only while playing.
    document.addEventListener(
      'mousedown',
      (e) => {
        if (!this.pointerLocked) return
        this.pressed.add(`Mouse${e.button}`)
        this.keys.add(`Mouse${e.button}`)
      },
      opts,
    )
    document.addEventListener('mouseup', (e) => this.keys.delete(`Mouse${e.button}`), opts)
    document.addEventListener('contextmenu', (e) => this.pointerLocked && e.preventDefault(), opts)
    window.addEventListener('blur', () => this.keys.clear(), opts)
    document.addEventListener(
      'mousemove',
      (e) => {
        if (!this.pointerLocked) return
        this.lookX += e.movementX
        this.lookY += e.movementY
      },
      opts,
    )
  }

  get pointerLocked(): boolean {
    return document.pointerLockElement === this.canvas
  }

  requestPointerLock(): void {
    // Rejected during the browser's re-lock cooldown; the pause screen then offers a click.
    void Promise.resolve(this.canvas.requestPointerLock()).catch(() => {})
  }

  /** Whether any key bound to `action` is held. */
  down(action: Action): boolean {
    return this.enabled && this.bindings[action].some((c) => this.keys.has(c))
  }

  /** Movement intent in camera space: x = right, y = forward, each in [-1, 1]. */
  move(): { x: number; y: number } {
    const x = Number(this.down('right')) - Number(this.down('left'))
    const y = Number(this.down('forward')) - Number(this.down('back'))
    return { x, y }
  }

  get run(): boolean {
    return this.down('run')
  }

  /** True once if a key bound to `action` was pressed this frame. */
  consumePress(action: Action): boolean {
    let hit = false
    for (const c of this.bindings[action]) hit = this.pressed.delete(c) || hit
    return hit && this.enabled
  }

  /** Called after each rendered frame: presses nobody consumed are dropped, never replayed later. */
  endFrame(): void {
    this.pressed.clear()
  }

  /** Returns and clears accumulated mouse movement in pixels. */
  consumeLook(): { x: number; y: number } {
    const look = { x: this.enabled ? this.lookX : 0, y: this.enabled ? this.lookY : 0 }
    this.lookX = 0
    this.lookY = 0
    return look
  }
}
