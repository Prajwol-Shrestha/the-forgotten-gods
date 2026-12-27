import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import type { CollisionWorld } from '../engine/collision'
import type { Input } from '../engine/input'
import type { CharacterController } from './controller'
import type { CameraVolume, System, Zone } from './runtime'

export type CameraMode = 'explore' | 'inspect'

/** Camera feel parameters; live-tunable in the dev panel. */
export const cameraTuning = {
  sensitivity: 0.002,
  invertY: false,
  minPitchDeg: -25,
  maxPitchDeg: 60,
  pivotHeight: 1.6,
  /** Pivot follow smoothing (higher = tighter). */
  followRate: 14,
  /** How fast the arm grows back after an obstruction clears. */
  recoverRate: 4,
  /** Gap kept between camera and walls. */
  wallMargin: 0.22,
  /** First-person view (V): eye on the traveller's head, wider pitch range. */
  firstPerson: { eyeHeight: 1.62, forward: 0.16, minPitchDeg: -75, maxPitchDeg: 80, fov: 72, blendRate: 9 },
  /** Object close-up (interaction inspect). */
  focus: { distance: 1.4, minDistance: 0.45 },
  /** How fast distance/shoulder/FOV/height move toward their targets. */
  blendRate: 4,
  /** Added while running (blended by speed). */
  run: { distance: 0.6, fov: 7 },
  /** Used under a ceiling (rooms, roofed corridors): lower pivot, wider FOV (added). */
  interior: { distance: 3, shoulder: 0.3, pivotHeight: 1.45, fov: 10, probe: 3 },
  modes: {
    explore: { distance: 3.8, shoulder: 0.45, fov: 60 },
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
const _look = new Vector3()
const RAY_OFFSETS: ReadonlyArray<readonly [number, number]> = [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]

/**
 * Third-person spring-arm camera: mouse look, shoulder offset, collision with
 * walls (5 rays sized to the near plane), mode blending. Runs once per frame.
 */
export class CameraRig implements System {
  readonly name = 'camera'
  yaw = 0
  pitch = MathUtils.degToRad(12)
  mode: CameraMode = 'explore'
  private collision: CollisionWorld | null = null
  private volumes: CameraVolume[] = []
  private readonly pivot = new Vector3()
  private arm = 0
  private distance: number
  private shoulder: number
  private fov: number
  private snapPivot = true
  private pivotHeight = cameraTuning.pivotHeight
  private runBlend = 0
  private interiorBlend = 0
  private focused = false
  private focusBlend = 0
  private orbitYaw = 0
  private orbitPitch = 0.3
  private readonly focusPoint = new Vector3()
  /** First-person view on/off (V); the blend eases between the two cameras. */
  firstPerson = false
  private fpBlend = 0
  private bodyHidden = false
  /** Called when the traveller's body should hide (camera inside the head) or show again. */
  onBodyHidden: ((hidden: boolean) => void) | null = null

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly input: Input,
    /** Point the camera follows (the traveller's feet, interpolated and smoothed). */
    private readonly target: () => Vector3,
    /** The traveller's controller, for facing and speed. */
    private readonly subject: () => CharacterController | null,
  ) {
    const m = cameraTuning.modes.explore
    this.distance = m.distance
    this.shoulder = m.shoulder
    this.fov = m.fov
    this.arm = m.distance
  }

  /** Close-up orbit around an object (inspect); null returns to the traveller. */
  private focusDistance = cameraTuning.focus.distance

  inspect(point: Vector3 | null, distance = cameraTuning.focus.distance, pitch = 0.3, yawOffset = 0): void {
    if (point) {
      this.focusPoint.copy(point)
      this.focusDistance = distance
      this.orbitYaw = Math.atan2(this.camera.position.x - point.x, this.camera.position.z - point.z) + yawOffset
      this.orbitPitch = pitch
    }
    this.focused = point !== null
  }

  enterZone(zone: Zone): void {
    this.focused = false
    this.focusBlend = 0
    this.collision = zone.collision
    this.volumes = zone.cameraVolumes
    this.yaw = zone.spawnFacing
    this.snapPivot = true
  }

  exitZone(): void {
    this.collision = null
    this.volumes = []
  }

  render(_alpha: number, frameTime: number): void {
    const t = cameraTuning
    const dt = Math.min(frameTime, 0.1)
    if (this.input.consumePress('inspect')) this.mode = this.mode === 'explore' ? 'inspect' : 'explore'
    if (this.input.consumePress('view')) this.firstPerson = !this.firstPerson
    const fp = t.firstPerson

    // Mouse look (per frame, not per simulation step, for responsiveness).
    const look = this.input.consumeLook()
    const invert = t.invertY ? -1 : 1
    if (this.focused) {
      // Mouse orbits the inspected object instead of turning the traveller's view.
      this.orbitYaw -= look.x * t.sensitivity
      this.orbitPitch = MathUtils.clamp(this.orbitPitch + look.y * t.sensitivity * invert, -0.3, 1.2)
    } else {
      this.yaw -= look.x * t.sensitivity
      this.pitch += look.y * t.sensitivity * invert
    }
    this.pitch = this.firstPerson
      ? MathUtils.clamp(this.pitch, MathUtils.degToRad(fp.minPitchDeg), MathUtils.degToRad(fp.maxPitchDeg))
      : MathUtils.clamp(this.pitch, MathUtils.degToRad(t.minPitchDeg), MathUtils.degToRad(t.maxPitchDeg))

    const c = this.subject()
    const run01 = c
      ? MathUtils.clamp((c.speed - c.tuning.walkSpeed) / (c.tuning.runSpeed - c.tuning.walkSpeed), 0, 1)
      : 0

    // Context blends: running widens; a ceiling overhead tightens.
    const target = this.target()
    const slow = 1 - Math.exp(-3 * dt)
    this.runBlend += (run01 - this.runBlend) * slow
    // Designer CAM_ volumes override the automatic ceiling check (D-47).
    let covered = 0
    const volume = this.volumes.find((v) => v.box.containsPoint(_pivot.set(target.x, target.y + 1, target.z)))
    if (volume) {
      covered = volume.profile === 'interior' ? 1 : 0
    } else if (this.collision) {
      _pivot.set(target.x, target.y + t.interior.pivotHeight, target.z)
      covered = this.collision.raycast(_pivot, _up, t.interior.probe) ? 1 : 0
    }
    // On zone entry the pivot snaps, so the indoor/outdoor profile snaps with it.
    this.interiorBlend = this.snapPivot ? covered : this.interiorBlend + (covered - this.interiorBlend) * slow

    const m = t.modes[this.mode]
    const inside = this.interiorBlend
    const outside = 1 - inside
    const goal = {
      distance: MathUtils.lerp(m.distance, Math.min(m.distance, t.interior.distance), inside) + t.run.distance * this.runBlend * outside,
      shoulder: MathUtils.lerp(m.shoulder, Math.min(m.shoulder, t.interior.shoulder), inside),
      fov: m.fov + t.run.fov * this.runBlend * outside + t.interior.fov * inside,
      pivotHeight: MathUtils.lerp(t.pivotHeight, t.interior.pivotHeight, inside),
    }
    const kb = 1 - Math.exp(-t.blendRate * dt)
    this.distance += (goal.distance - this.distance) * kb
    this.shoulder += (goal.shoulder - this.shoulder) * kb
    this.fov += (goal.fov - this.fov) * kb
    this.pivotHeight += (goal.pivotHeight - this.pivotHeight) * kb

    // Pivot follows the target smoothly.
    _pivot.set(target.x, target.y + this.pivotHeight, target.z)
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

    // First person: eye at head height, a little forward of the face, looking along yaw/pitch.
    this.fpBlend += ((this.firstPerson ? 1 : 0) - this.fpBlend) * (1 - Math.exp(-fp.blendRate * dt))
    if (this.firstPerson && this.fpBlend > 0.999) this.fpBlend = 1
    if (this.fpBlend > 0.001) {
      _from.set(target.x - Math.sin(this.yaw) * fp.forward, target.y + fp.eyeHeight, target.z - Math.cos(this.yaw) * fp.forward)
      this.camera.position.lerp(_from, this.fpBlend)
      _look.copy(_from).sub(_back)
      this.camera.lookAt(_dir.copy(armOrigin).lerp(_look, this.fpBlend))
    }
    const hide = this.fpBlend > 0.6
    if (hide !== this.bodyHidden) {
      this.bodyHidden = hide
      this.onBodyHidden?.(hide)
    }
    const fov = MathUtils.lerp(this.fov, fp.fov, this.fpBlend)

    // Inspect: blend to an orbit around the object, pulled in by walls.
    this.focusBlend += ((this.focused ? 1 : 0) - this.focusBlend) * (1 - Math.exp(-8 * dt))
    if (this.focusBlend > 0.001) {
      const op = Math.cos(this.orbitPitch)
      _dir.set(Math.sin(this.orbitYaw) * op, Math.sin(this.orbitPitch), Math.cos(this.orbitYaw) * op)
      let d = this.focusDistance
      const hit = this.collision?.raycast(this.focusPoint, _dir, d + t.wallMargin)
      if (hit) d = Math.max(t.focus.minDistance, hit.distance - t.wallMargin)
      _from.copy(this.focusPoint).addScaledVector(_dir, d)
      this.camera.position.lerp(_from, this.focusBlend)
      this.camera.lookAt(_look.copy(armOrigin).lerp(this.focusPoint, this.focusBlend))
    }
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov
      this.camera.updateProjectionMatrix()
    }
  }
}
