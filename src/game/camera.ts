import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import type { CollisionWorld } from '../engine/collision'
import type { Input } from '../engine/input'
import type { System, Zone } from './runtime'

export type CameraMode = 'explore' | 'inspect'

/** Camera feel parameters; live-tunable in the dev panel. */
export const cameraTuning = {
  sensitivity: 0.0022,
  invertY: false,
  minPitchDeg: -25,
  maxPitchDeg: 60,
  pivotHeight: 1.55,
  /** Pivot follow smoothing (higher = tighter). */
  followRate: 20,
  /** How fast the arm grows back after an obstruction clears. */
  recoverRate: 5,
  /** Gap kept between camera and walls. */
  wallMargin: 0.22,
  modeBlendRate: 6,
  modes: {
    explore: { distance: 3.4, shoulder: 0.45, fov: 60 },
    inspect: { distance: 1.5, shoulder: 0.25, fov: 45 },
  } satisfies Record<CameraMode, { distance: number; shoulder: number; fov: number }>,
}

const _pivot = new Vector3()
const _back = new Vector3()
const _right = new Vector3()
const _dir = new Vector3()
const _origin = new Vector3()
const _from = new Vector3()
const _up = new Vector3(0, 1, 0)
const RAY_OFFSETS: ReadonlyArray<readonly [number, number]> = [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]

/**
 * Third-person spring-arm camera: mouse look, shoulder offset, collision with
 * walls (5 rays sized to the near plane), mode blending. Runs once per frame.
 */
export class CameraRig implements System {
  readonly name = 'camera'
  yaw = 0
  pitch = MathUtils.degToRad(15)
  mode: CameraMode = 'explore'
  private collision: CollisionWorld | null = null
  private readonly pivot = new Vector3()
  private arm = 0
  private distance: number
  private shoulder: number
  private fov: number
  private snapPivot = true

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly input: Input,
    /** Point the camera follows (the traveller's feet, interpolated and smoothed). */
    private readonly target: () => Vector3,
  ) {
    const m = cameraTuning.modes.explore
    this.distance = m.distance
    this.shoulder = m.shoulder
    this.fov = m.fov
    this.arm = m.distance
  }

  enterZone(zone: Zone): void {
    this.collision = zone.collision
    this.yaw = zone.spawnFacing
    this.snapPivot = true
  }

  exitZone(): void {
    this.collision = null
  }

  render(_alpha: number, frameTime: number): void {
    const t = cameraTuning
    const dt = Math.min(frameTime, 0.1)
    if (this.input.consumePress('KeyC')) this.mode = this.mode === 'explore' ? 'inspect' : 'explore'

    // Mouse look (per frame, not per simulation step, for responsiveness).
    const look = this.input.consumeLook()
    this.yaw -= look.x * t.sensitivity
    this.pitch += look.y * t.sensitivity * (t.invertY ? -1 : 1)
    this.pitch = MathUtils.clamp(this.pitch, MathUtils.degToRad(t.minPitchDeg), MathUtils.degToRad(t.maxPitchDeg))

    // Mode blend.
    const m = t.modes[this.mode]
    const kb = 1 - Math.exp(-t.modeBlendRate * dt)
    this.distance += (m.distance - this.distance) * kb
    this.shoulder += (m.shoulder - this.shoulder) * kb
    this.fov += (m.fov - this.fov) * kb

    // Pivot follows the target smoothly.
    const target = this.target()
    _pivot.set(target.x, target.y + t.pivotHeight, target.z)
    if (this.snapPivot) {
      this.pivot.copy(_pivot)
      this.snapPivot = false
    } else {
      this.pivot.lerp(_pivot, 1 - Math.exp(-t.followRate * dt))
    }

    // Arm direction (from pivot toward the camera) and shoulder offset.
    const cp = Math.cos(this.pitch)
    _back.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp)
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw))
    let shoulder = this.shoulder
    if (this.collision) {
      const hit = this.collision.raycast(this.pivot, _right, shoulder + t.wallMargin)
      if (hit) shoulder = Math.max(0, hit.distance - t.wallMargin)
    }
    const armOrigin = _origin.copy(this.pivot).addScaledVector(_right, shoulder)

    // Collision: shortest of 5 rays around the arm, sized to the near plane.
    let allowed = this.distance
    if (this.collision) {
      const halfH = Math.tan(MathUtils.degToRad(this.fov / 2)) * this.camera.near * 1.5 + 0.05
      const halfW = halfH * this.camera.aspect
      const camUp = _dir.crossVectors(_back, _right).normalize()
      for (const [ox, oy] of RAY_OFFSETS) {
        const from = _from.copy(armOrigin).addScaledVector(_right, ox * halfW).addScaledVector(camUp, oy * halfH)
        const hit = this.collision.raycast(from, _back, this.distance + t.wallMargin)
        if (hit) allowed = Math.min(allowed, Math.max(0.15, hit.distance - t.wallMargin))
      }
    }
    // Snap in instantly when obstructed; ease back out when clear.
    this.arm = allowed < this.arm ? allowed : this.arm + (allowed - this.arm) * (1 - Math.exp(-t.recoverRate * dt))

    this.camera.position.copy(armOrigin).addScaledVector(_back, this.arm)
    this.camera.up.copy(_up)
    this.camera.lookAt(armOrigin)
    if (Math.abs(this.camera.fov - this.fov) > 0.01) {
      this.camera.fov = this.fov
      this.camera.updateProjectionMatrix()
    }
  }
}
