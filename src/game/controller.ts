import { Vector3 } from 'three'
import { Capsule } from 'three/examples/jsm/math/Capsule.js'
import type { CollisionWorld, RayHit } from '../engine/collision'

/** Movement feel parameters; live-tunable in the dev panel. */
export const movementTuning = {
  walkSpeed: 1.8,
  runSpeed: 4.4,
  acceleration: 9,
  deceleration: 11,
  turnRate: 10,
  /** 0 = no slowdown when turning; 1 = full stop until facing the new direction. */
  turnSlowdown: 0.85,
  gravity: 22,
  stepHeight: 0.35,
  maxSlopeDeg: 38,
  snapDistance: 0.45,
  radius: 0.3,
  height: 1.75,
}
export type MovementTuning = typeof movementTuning

export interface MoveInput {
  /** Desired direction in world space (x, z), length 0..1. */
  x: number
  z: number
  run: boolean
}

const DOWN = new Vector3(0, -1, 0)
const FOOTPRINT: ReadonlyArray<readonly [number, number]> = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]
const _origin = new Vector3()
const _push = new Vector3()
const _before = new Vector3()

/**
 * Kinematic "floating capsule" controller.
 * The collision capsule starts stepHeight above the feet, so low obstacles (steps,
 * thresholds, uneven ground) never touch it; a downward ray places the feet on the
 * ground. Steeper-than-walkable ground blocks movement; walls push the capsule out.
 * Pure simulation (no rendering, no input) so it can be unit-tested.
 */
export class CharacterController {
  /** Feet position. */
  readonly position = new Vector3()
  readonly velocity = new Vector3()
  grounded = false
  /** Facing angle around Y (radians); 0 = facing -Z. */
  facing = 0
  /** Horizontal speed after collision, for animation blending. */
  speed = 0
  /** Feet height change from stepping this frame (for visual smoothing). */
  stepOffset = 0
  private readonly capsule = new Capsule()

  constructor(
    private readonly world: CollisionWorld,
    readonly tuning: MovementTuning = movementTuning,
  ) {}

  teleport(feet: Vector3, facing = this.facing): void {
    this.position.copy(feet)
    this.velocity.set(0, 0, 0)
    this.facing = facing
    this.grounded = false
  }

  step(input: MoveInput, dt: number): void {
    const t = this.tuning
    this.steer(input, dt)
    _before.copy(this.position)

    // 1. Horizontal move with wall collision, in sub-steps to prevent tunnelling.
    const dx = this.velocity.x * dt
    const dz = this.velocity.z * dt
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (t.radius * 0.5)))
    for (let i = 0; i < n; i++) {
      this.position.x += dx / n
      this.position.z += dz / n
      this.resolveCapsule()
    }

    // 2. Ground: ray down from the capsule's lower sphere centre.
    const minGroundY = Math.cos((t.maxSlopeDeg * Math.PI) / 180)
    const reachBelow = this.grounded ? t.snapDistance : Math.max(0, -this.velocity.y * dt) + 0.01
    const ground = this.probeGround(t.stepHeight + reachBelow)
    const groundY = ground ? this.position.y + t.stepHeight - (ground.distance - t.radius) : -Infinity
    const steep = ground !== null && ground.normal.y < minGroundY

    if (steep && groundY > _before.y + 0.02) {
      // Too steep to climb: undo the horizontal move and stop pushing into it.
      this.position.x = _before.x
      this.position.z = _before.z
      this.velocity.x = 0
      this.velocity.z = 0
    }

    this.stepOffset = 0
    if (this.grounded && ground && !steep) {
      this.stepOffset = groundY - this.position.y
      this.position.y = groundY
      this.velocity.y = 0
    } else {
      // Airborne (ledge, fall, or standing on something too steep).
      this.velocity.y -= t.gravity * dt
      this.position.y += this.velocity.y * dt
      if (ground && !steep && this.position.y <= groundY) {
        this.position.y = groundY
        this.velocity.y = 0
        this.grounded = true
      } else {
        this.grounded = false
      }
    }
    this.resolveCapsule()

    this.speed = Math.hypot(this.position.x - _before.x, this.position.z - _before.z) / dt
  }

  /**
   * The traveller moves where they face. Facing turns toward the input; while
   * still facing away from it, speed drops (turnSlowdown), so a reversal is a
   * quick pivot rather than skating backwards. Gives movement a sense of mass.
   */
  private steer(input: MoveInput, dt: number): void {
    const t = this.tuning
    const len = Math.min(1, Math.hypot(input.x, input.z))
    let target = 0
    if (len > 0.01) {
      const desired = Math.atan2(-input.x, -input.z)
      this.facing = wrapAngle(this.facing + wrapAngle(desired - this.facing) * (1 - Math.exp(-t.turnRate * dt)))
      const align = Math.max(0, Math.cos(wrapAngle(desired - this.facing)))
      target = (input.run ? t.runSpeed : t.walkSpeed) * len * (1 - t.turnSlowdown * (1 - align))
    }
    const current = Math.hypot(this.velocity.x, this.velocity.z)
    const k = 1 - Math.exp(-(target > current ? t.acceleration : t.deceleration) * dt)
    this.velocity.x += (-Math.sin(this.facing) * target - this.velocity.x) * k
    this.velocity.z += (-Math.cos(this.facing) * target - this.velocity.z) * k
  }

  /**
   * Highest ground under a 5-ray footprint (centre + 4 at half radius).
   * Several rays also cover the case where a single ray lands exactly on a
   * triangle edge and misses (seen with the Octree's ray-triangle test).
   */
  private probeGround(below: number): RayHit | null {
    const t = this.tuning
    const o = t.radius * 0.5
    let best: RayHit | null = null
    for (const [ox, oz] of FOOTPRINT) {
      _origin.set(this.position.x + ox * o, this.position.y + t.stepHeight + t.radius, this.position.z + oz * o)
      const hit = this.world.raycast(_origin, DOWN, t.radius + below)
      if (hit && (!best || hit.distance < best.distance)) best = hit
    }
    return best
  }

  /** Pushes the capsule out of walls and ceilings. */
  private resolveCapsule(): void {
    for (let iter = 0; iter < 4; iter++) {
      this.syncCapsule()
      const c = this.world.capsuleContact(this.capsule)
      if (!c || c.depth < 1e-6) return
      if (c.normal.y < -0.3) {
        this.position.addScaledVector(c.normal, c.depth)
        if (this.velocity.y > 0) this.velocity.y = 0
        continue
      }
      _push.set(c.normal.x, 0, c.normal.z)
      const h = _push.length()
      if (h < 1e-6) {
        this.position.y += c.depth // pushed straight up, e.g. landed on a post
        continue
      }
      _push.divideScalar(h)
      this.position.addScaledVector(_push, c.depth / h)
      const into = this.velocity.x * _push.x + this.velocity.z * _push.z
      if (into < 0) {
        this.velocity.x -= _push.x * into
        this.velocity.z -= _push.z * into
      }
    }
  }

  private syncCapsule(): void {
    const t = this.tuning
    this.capsule.radius = t.radius
    this.capsule.start.set(this.position.x, this.position.y + t.stepHeight + t.radius, this.position.z)
    this.capsule.end.set(this.position.x, this.position.y + t.height - t.radius, this.position.z)
  }
}

function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a))
}
