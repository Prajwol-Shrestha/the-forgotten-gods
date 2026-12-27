import { Group, Object3D, Vector3 } from 'three'
import { Disposer } from '../engine/disposer'
import type { Input } from '../engine/input'
import { CharacterController, movementTuning } from './controller'
import type { Figure } from './character'
import { Mannequin } from './mannequin'
import type { System, Zone } from './runtime'

const _chest = new Vector3()

/**
 * The traveller: input → controller (fixed step) → interpolated visual (render).
 * Persistent across zones; the controller is rebuilt per zone's collision world.
 */
export class PlayerSystem implements System {
  readonly name = 'player'
  controller: CharacterController | null = null
  /** True while inspecting or reading: movement input is ignored. */
  frozen = false
  /** Combat: no steering while an attack winds up or lands. */
  attacking = false
  private dodgeLeft = 0
  private dodgeDir = { x: 0, z: -1 }
  /** Interpolated feet position used by camera and visuals. */
  readonly renderPosition = new Vector3()
  renderFacing = 0
  /** Positioned and turned with the traveller; the camera follows it. */
  readonly visual = new Group()
  /** Lean pivot at the feet (any figure gets the same lean). */
  private readonly lean = new Group()
  private readonly prev = new Vector3()
  private prevFacing = 0
  /** Visual-only vertical offset that smooths step pops. */
  private stepSmoothing = 0
  private figure!: Figure
  private figureDisposer: Disposer | null = null
  /** Smoothed speed for animation blending (avoids flicker on contact jitter). */
  private animSpeed = 0
  private lastRenderFacing = 0

  constructor(
    private readonly input: Input,
    /** Camera yaw (radians); movement is camera-relative. */
    private readonly cameraYaw: () => number,
    parent: Object3D,
    /** Used to fade the figure when the camera is pressed close to it. */
    private readonly camera: Object3D,
  ) {
    this.visual.add(this.lean)
    parent.add(this.visual)
    this.setFigure(new Mannequin())
  }

  /** Swaps the visible figure (e.g. mannequin → loaded GLB), disposing the old one. */
  setFigure(figure: Figure): void {
    this.figureDisposer?.dispose()
    this.figure?.root.removeFromParent()
    const d = new Disposer()
    d.trackObject(figure.root)
    d.track(() => figure.dispose())
    this.figureDisposer = d
    this.figure = figure
    this.lean.add(figure.root)
  }

  enterZone(zone: Zone): void {
    this.controller = new CharacterController(zone.collision, movementTuning)
    this.controller.teleport(zone.spawn, zone.spawnFacing)
    this.prev.copy(zone.spawn)
    this.prevFacing = zone.spawnFacing
    this.renderPosition.copy(zone.spawn)
  }

  exitZone(): void {
    this.controller = null
  }

  update(dt: number): void {
    const c = this.controller
    if (!c) return
    this.prev.copy(c.position)
    this.prevFacing = c.facing
    const m = this.frozen || this.attacking ? { x: 0, y: 0 } : this.input.move()
    const yaw = this.cameraYaw()
    // Camera-relative: forward = -Z rotated by yaw.
    const sin = Math.sin(yaw)
    const cos = Math.cos(yaw)
    const x = m.x * cos - m.y * sin
    const z = -m.x * sin - m.y * cos
    if (this.dodgeLeft > 0) {
      this.dodgeLeft -= dt
      c.step({ ...this.dodgeDir, run: true }, dt)
    } else c.step({ x, z, run: !this.frozen && this.input.run }, dt)
    this.stepSmoothing -= c.stepOffset
  }

  /** Dodge roll: a short burst in the held direction (or backwards if none). */
  dodge(seconds: number): void {
    const c = this.controller
    if (!c) return
    const m = this.input.move()
    const yaw = this.cameraYaw()
    const sin = Math.sin(yaw)
    const cos = Math.cos(yaw)
    const x = m.x * cos - m.y * sin
    const z = -m.x * sin - m.y * cos
    const len = Math.hypot(x, z)
    this.dodgeDir = len > 0.1 ? { x: x / len, z: z / len } : { x: Math.sin(c.facing), z: Math.cos(c.facing) }
    this.dodgeLeft = seconds
  }

  render(alpha: number, frameTime: number): void {
    const c = this.controller
    if (!c) return
    this.renderPosition.lerpVectors(this.prev, c.position, alpha)
    let d = c.facing - this.prevFacing
    d = Math.atan2(Math.sin(d), Math.cos(d))
    this.renderFacing = this.prevFacing + d * alpha
    this.stepSmoothing *= Math.exp(-18 * frameTime)
    this.visual.position.copy(this.renderPosition)
    this.visual.position.y += this.stepSmoothing
    this.visual.rotation.y = this.renderFacing
    const prevAnimSpeed = this.animSpeed
    this.animSpeed += (c.speed - this.animSpeed) * (1 - Math.exp(-12 * frameTime))
    const df = Math.atan2(Math.sin(this.renderFacing - this.lastRenderFacing), Math.cos(this.renderFacing - this.lastRenderFacing))
    this.lastRenderFacing = this.renderFacing
    const accel = frameTime > 0 ? (this.animSpeed - prevAnimSpeed) / frameTime : 0
    const turnRate = frameTime > 0 ? df / frameTime : 0
    this.figure.update(this.animSpeed, c.tuning.walkSpeed, c.tuning.runSpeed, frameTime)
    // Lean: forward with speed and acceleration, back when braking, sideways into turns.
    const k = 1 - Math.exp(-8 * frameTime)
    const leanFwd = Math.max(-0.12, Math.min(0.2, 0.05 * (this.animSpeed / c.tuning.runSpeed) + 0.025 * accel))
    const leanSide = Math.max(-0.22, Math.min(0.22, 0.035 * turnRate * this.animSpeed))
    this.lean.rotation.x += (-leanFwd - this.lean.rotation.x) * k
    this.lean.rotation.z += (leanSide - this.lean.rotation.z) * k
    // Fade between 1.3 m and 0.7 m from the chest so the camera never sits inside an opaque body.
    _chest.copy(this.visual.position).y += 1.2
    const near = this.camera.position.distanceTo(_chest)
    this.figure.setOpacity(Math.min(1, Math.max(0.15, (near - 0.7) / 0.6)))
  }

  dispose(): void {
    this.visual.removeFromParent()
    this.figureDisposer?.dispose()
  }
}
