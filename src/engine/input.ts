/**
 * Keyboard + mouse → actions. Mouse movement accumulates while pointer lock is
 * active and is consumed once per rendered frame by the camera.
 */
export class Input {
  private readonly keys = new Set<string>()
  private readonly pressed = new Set<string>()
  private lookX = 0
  private lookY = 0
  /** False while a UI panel owns the keyboard. */
  enabled = true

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
    void this.canvas.requestPointerLock()
  }

  private down(...codes: string[]): boolean {
    return this.enabled && codes.some((c) => this.keys.has(c))
  }

  /** Movement intent in camera space: x = right, y = forward, each in [-1, 1]. */
  move(): { x: number; y: number } {
    const x = Number(this.down('KeyD', 'ArrowRight')) - Number(this.down('KeyA', 'ArrowLeft'))
    const y = Number(this.down('KeyW', 'ArrowUp')) - Number(this.down('KeyS', 'ArrowDown'))
    return { x, y }
  }

  get run(): boolean {
    return this.down('ShiftLeft', 'ShiftRight')
  }

  /** True once per physical key press (consumed on read). */
  consumePress(code: string): boolean {
    const hit = this.pressed.has(code)
    this.pressed.delete(code)
    return hit && this.enabled
  }

  /** Returns and clears accumulated mouse movement in pixels. */
  consumeLook(): { x: number; y: number } {
    const look = { x: this.enabled ? this.lookX : 0, y: this.enabled ? this.lookY : 0 }
    this.lookX = 0
    this.lookY = 0
    return look
  }
}
