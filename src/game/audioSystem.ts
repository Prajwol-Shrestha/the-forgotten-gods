import { Vector3 } from 'three'
import { zones, type ZoneDef } from '../content/zones'
import type { AudioEngine, Ambience, Surface } from '../engine/audio'
import type { CollisionWorld } from '../engine/collision'
import type { PlayerSystem } from './player'
import type { CameraVolume, System, Trigger, Zone } from './runtime'

export const footstepTuning = {
  /** Metres per footstep at walk and at full run. */
  strideWalk: 0.75,
  strideRun: 1.2,
  /** Movement larger than this in one step is a teleport, not walking. */
  maxStepMove: 1,
}

/** Stride length (m) for a speed, blending walk → run. */
export function strideFor(speed: number, walkSpeed: number, runSpeed: number, t = footstepTuning): number {
  const run01 = Math.min(1, Math.max(0, (speed - walkSpeed) / (runSpeed - walkSpeed)))
  return t.strideWalk + (t.strideRun - t.strideWalk) * run01
}

/** Ambience for a position: ambience trigger > interior volume override > zone default. */
export function ambienceAt(p: Vector3, def: ZoneDef['environment'], triggers: readonly Trigger[], volumes: readonly CameraVolume[]): Ambience {
  const trig = triggers.find((t) => t.ambience && t.box.containsPoint(p))
  if (trig) return trig.ambience as Ambience
  if (def.interiorAmbience && volumes.some((v) => v.profile === 'interior' && v.box.containsPoint(p))) return def.interiorAmbience
  return def.ambience ?? 'silence'
}

const _prev = new Vector3()
const _probe = new Vector3()

/** Footsteps by surface and ambience zones (architecture §15). */
export class AudioSystem implements System {
  readonly name = 'audio'
  private collision: CollisionWorld | null = null
  private triggers: Trigger[] = []
  private volumes: CameraVolume[] = []
  private env: ZoneDef['environment'] | null = null
  private walked = 0
  private tick = 0
  private hasPrev = false

  constructor(
    private readonly audio: AudioEngine,
    private readonly player: PlayerSystem,
  ) {}

  enterZone(zone: Zone): void {
    this.collision = zone.collision
    this.triggers = zone.triggers
    this.volumes = zone.cameraVolumes
    this.env = (zones as Record<string, ZoneDef>)[zone.id]?.environment ?? null
    this.hasPrev = false
    this.walked = 0
  }

  exitZone(): void {
    this.collision = null
    this.triggers = []
    this.volumes = []
  }

  update(): void {
    const c = this.player.controller
    if (!c || !this.env) return
    if (++this.tick % 15 === 0) {
      _probe.copy(c.position).setY(c.position.y + 1)
      this.audio.setAmbience(ambienceAt(_probe, this.env, this.triggers, this.volumes))
    }
    const moved = this.hasPrev ? Math.hypot(c.position.x - _prev.x, c.position.z - _prev.z) : 0
    _prev.copy(c.position)
    this.hasPrev = true
    if (!c.grounded || moved > footstepTuning.maxStepMove) return
    this.walked += moved
    const stride = strideFor(c.speed, c.tuning.walkSpeed, c.tuning.runSpeed)
    if (this.walked < stride) return
    this.walked -= stride
    _probe.copy(c.position).setY(c.position.y + 0.3)
    const surface = (this.collision?.surfaceAt(_probe, 1) ?? 'snow') as Surface
    const run01 = (stride - footstepTuning.strideWalk) / (footstepTuning.strideRun - footstepTuning.strideWalk)
    this.audio.footstep(surface, 0.55 + 0.45 * run01)
  }
}
