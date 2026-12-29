import { Vector3, type Camera } from 'three'
import { zones, type ZoneDef } from '../content/zones'
import { FOOTSTEP_SOUND, type MusicId } from '../content/audio'
import type { AudioEngine, Ambience, Emitter, Surface } from '../engine/audio'
import type { CollisionWorld } from '../engine/collision'
import type { PlayerSystem } from './player'
import type { CameraVolume, LightAnchor, System, Trigger, Zone } from './runtime'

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
const _fwd = new Vector3()

/** Optional context the audio system reads each frame (kept as callbacks: no system internals). */
export interface AudioContextHooks {
  /** Listener pose (the game camera). */
  camera: Camera
  /** Music cue for the moment, e.g. tension while an echo shows or enemies are active. */
  music?: (zoneId: string) => MusicId | null
  /** An echo tableau is showing. */
  echoShowing?: () => boolean
}

/** Default cue rules: sanctuary > tension > exploration. */
export function musicFor(zoneId: string, tense: boolean): MusicId {
  if (tense) return 'tension'
  return zoneId === 'sanctuary' ? 'sanctuary' : 'explore'
}

/** Footsteps by surface, ambience zones, hearth emitters, listener and music (architecture §15, D-56). */
export class AudioSystem implements System {
  readonly name = 'audio'
  private collision: CollisionWorld | null = null
  private triggers: Trigger[] = []
  private volumes: CameraVolume[] = []
  private lights: LightAnchor[] = []
  private env: ZoneDef['environment'] | null = null
  private zoneId = ''
  private walked = 0
  private steps = 0
  private tick = 0
  private hasPrev = false
  private emitters: Emitter[] = []
  private echoWas = false
  private visited = false

  constructor(
    private readonly audio: AudioEngine,
    private readonly player: PlayerSystem,
    private readonly hooks: AudioContextHooks,
  ) {}

  enterZone(zone: Zone): void {
    this.collision = zone.collision
    this.triggers = zone.triggers
    this.volumes = zone.cameraVolumes
    this.lights = zone.lights
    this.zoneId = zone.id
    this.env = (zones as Record<string, ZoneDef>)[zone.id]?.environment ?? null
    this.hasPrev = false
    this.walked = 0
    if (this.visited) this.audio.play('door') // every zone change is a door (architecture §4.1)
    this.visited = true
    this.placeEmitters()
  }

  exitZone(): void {
    for (const e of this.emitters) e.stop()
    this.emitters = []
    this.collision = null
    this.triggers = []
    this.volumes = []
    this.lights = []
  }

  /** Hearth fire at each LIGHT_ hearth anchor (interior-volume centres as fallback). */
  private placeEmitters(): void {
    for (const e of this.emitters) e.stop()
    const hearths = this.lights.filter((l) => l.kind === 'hearth')
    if (hearths.length) {
      this.emitters = hearths.map((l) => this.audio.emitter('hearth', l.position.x, l.position.y, l.position.z))
      return
    }
    this.emitters = this.volumes
      .filter((v) => v.profile === 'interior')
      .map((v) => {
        v.box.getCenter(_probe)
        return this.audio.emitter('hearth', _probe.x, v.box.min.y + 0.6, _probe.z)
      })
  }

  private hasHearth(): boolean {
    return this.lights.some((l) => l.kind === 'hearth') || this.volumes.some((v) => v.profile === 'interior')
  }

  update(): void {
    // Emitters need a running context; zones entered before the first click get them late.
    if (this.audio.started && !this.emitters.length && this.hasHearth()) this.placeEmitters()
    const cam = this.hooks.camera
    cam.getWorldDirection(_fwd)
    this.audio.setListener(cam.position.x, cam.position.y, cam.position.z, _fwd.x, _fwd.y, _fwd.z)

    const echo = this.hooks.echoShowing?.() ?? false
    if (echo && !this.echoWas) this.audio.play('echo.enter')
    this.echoWas = echo

    const c = this.player.controller
    if (!c || !this.env) return
    if (++this.tick % 15 === 0) {
      _probe.copy(c.position).setY(c.position.y + 1)
      this.audio.setAmbience(ambienceAt(_probe, this.env, this.triggers, this.volumes))
      this.audio.setMusic(this.hooks.music?.(this.zoneId) ?? null)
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
    this.audio.play(FOOTSTEP_SOUND[surface], 0.6 + 0.4 * run01)
    // Coat and pack movement: every other step when running, now and then when walking.
    if (++this.steps % 2 === 0 && (run01 > 0.5 || Math.random() < 0.25)) this.audio.play('cloth', 0.6 + 0.6 * run01)
  }
}
