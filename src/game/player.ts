import { Object3D, Vector3 } from 'three'
import { Disposer } from '../engine/disposer'
import type { Input } from '../engine/input'
import { CharacterController, movementTuning } from './controller'
import { Mannequin } from './mannequin'

const _chest = new Vector3()
import type { System, Zone } from './runtime'

/**
 * The traveller: input → controller (fixed step) → interpolated visual (render).
 * Persistent across zones; the controller is rebuilt per zone's collision world.
 */
export class PlayerSystem implements System {
  readonly name = 'player'
  controller: CharacterController | null = null
  /** Interpolated feet position used by camera and visuals. */
  readonly renderPosition = new Vector3()
  renderFacing = 0
  readonly visual: Object3D
  private readonly prev = new Vector3()
  private prevFacing = 0
  /** Visual-only vertical offset that smooths step pops. */
  private stepSmoothing = 0
  private readonly disposer = new Disposer()
  private readonly figure: Mannequin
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
    const figure = new Mannequin()
    this.figure = figure
    this.visual = figure.root
    this.disposer.trackObject(this.visual)
    this.disposer.track(() => figure.dispose())
    parent.add(this.visual)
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
    const m = this.input.move()
    const yaw = this.cameraYaw()
    // Camera-relative: forward = -Z rotated by yaw.
    const sin = Math.sin(yaw)
    const cos = Math.cos(yaw)
    const x = m.x * cos - m.y * sin
    const z = -m.x * sin - m.y * cos
    c.step({ x, z, run: this.input.run }, dt)
    this.stepSmoothing -= c.stepOffset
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
    this.figure.update(this.animSpeed, c.tuning.walkSpeed, c.tuning.runSpeed, frameTime, accel, turnRate)
    // Fade between 1.3 m and 0.7 m from the chest so the camera never sits inside an opaque body.
    _chest.copy(this.visual.position).y += 1.2
    const near = this.camera.position.distanceTo(_chest)
    this.figure.setOpacity(Math.min(1, Math.max(0.15, (near - 0.7) / 0.6)))
  }

  dispose(): void {
    this.visual.removeFromParent()
    this.disposer.dispose()
  }
}
