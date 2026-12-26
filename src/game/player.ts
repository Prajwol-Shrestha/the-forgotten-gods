import { CapsuleGeometry, BoxGeometry, Group, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three'
import { Disposer } from '../engine/disposer'
import type { Input } from '../engine/input'
import { CharacterController, movementTuning } from './controller'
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

  constructor(
    private readonly input: Input,
    /** Camera yaw (radians); movement is camera-relative. */
    private readonly cameraYaw: () => number,
    parent: Object3D,
    visual?: Object3D,
  ) {
    this.visual = visual ?? placeholderFigure()
    this.disposer.trackObject(this.visual)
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
  }

  dispose(): void {
    this.visual.removeFromParent()
    this.disposer.dispose()
  }
}

/** Capsule body with a nose so facing is readable. Replaced by the mannequin. */
function placeholderFigure(): Object3D {
  const g = new Group()
  const mat = new MeshStandardMaterial({ color: 0xd9cbb0, roughness: 0.8 })
  const body = new Mesh(new CapsuleGeometry(0.28, 1.15, 6, 12), mat)
  body.position.y = 0.875
  const nose = new Mesh(new BoxGeometry(0.12, 0.08, 0.2), mat)
  nose.position.set(0, 1.55, -0.3)
  for (const m of [body, nose]) m.castShadow = true
  g.add(body, nose)
  return g
}
