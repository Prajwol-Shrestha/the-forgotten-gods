import { MathUtils, PointLight, SpotLight, Vector3, type Mesh, type MeshStandardMaterial, type PerspectiveCamera, type Scene } from 'three'
import type { CollisionWorld } from '../engine/collision'
import type { Input } from '../engine/input'
import type { PlayerSystem } from './player'
import type { System, Zone } from './runtime'

/**
 * Tuning. The carried glow is [RECOMMENDED], not specified in the GDD: an
 * ordinary traveller's lantern gives a little light even when lowered, which
 * keeps unlit interiors readable.
 */
export const lanternTuning = {
  color: 0xffc98a,
  glow: { intensity: 2.2, distance: 6 },
  spot: { intensity: 28, distance: 9, angleDeg: 32, penumbra: 0.55 },
  /** Aim ray length from the camera; beyond this the beam points into the distance. */
  reach: 4,
  /** Raking reveal: full within `near` m of the light, gone beyond `far`. */
  /** `counts`: opacity at which a revealed name is recorded (investigation). */
  reveal: { near: 1.6, far: 3.2, fadeRate: 6, counts: 0.6 },
}

/** Reveal amount (0..1) for a detail at `point`, lit by a spot at `from` pointing along `dir`. */
export function revealAmount(from: Vector3, dir: Vector3, point: Vector3, t = lanternTuning): number {
  _to.subVectors(point, from)
  const d = _to.length()
  if (d < 1e-4) return 1
  const cos = _to.dot(dir) / d
  const cone = Math.cos(MathUtils.degToRad(t.spot.angleDeg))
  const inBeam = MathUtils.clamp((cos - cone) / (1 - cone) * 2.5, 0, 1)
  const near = 1 - MathUtils.smoothstep(d, t.reveal.near, t.reveal.far)
  return inBeam * near
}

const _to = new Vector3()
const _hand = new Vector3()
const _aim = new Vector3()
const _forward = new Vector3()
const _right = new Vector3()
const _dir = new Vector3()
const _centre = new Vector3()

/**
 * The traveller's lantern (GDD §8.3): F raises it, pointing a spotlight at what
 * the camera faces; RAKE details in range fade in under the raking light.
 * Lights stay in the scene with constant count (no shader recompiles on toggle).
 */
export class LanternSystem implements System {
  readonly name = 'lantern'
  raised = false
  private readonly glow: PointLight
  private readonly spot: SpotLight
  private collision: CollisionWorld | null = null
  private layers: { mesh: Mesh; centre: Vector3; opacity: number }[] = []

  /** Called each frame a RAKE layer is clearly revealed (by mesh name). */
  onReveal?: (layerName: string) => void
  /** Layers shown fully regardless of the lantern (village consequence states). */
  alwaysShow?: (layerName: string) => boolean

  constructor(
    scene: Scene,
    private readonly input: Input,
    private readonly camera: PerspectiveCamera,
    private readonly player: PlayerSystem,
  ) {
    const t = lanternTuning
    this.glow = new PointLight(t.color, t.glow.intensity, t.glow.distance, 2)
    this.spot = new SpotLight(t.color, 0, t.spot.distance, MathUtils.degToRad(t.spot.angleDeg), t.spot.penumbra, 2)
    scene.add(this.glow, this.spot, this.spot.target)
  }

  enterZone(zone: Zone): void {
    this.collision = zone.collision
    this.layers = zone.rakeLayers.map((mesh) => ({ mesh, centre: mesh.getWorldPosition(new Vector3()), opacity: 0 }))
  }

  exitZone(): void {
    this.collision = null
    this.layers = []
  }

  update(): void {
    if (this.input.consumePress('lantern') && !this.player.frozen) this.raised = !this.raised
  }

  render(_alpha: number, frameTime: number): void {
    const t = lanternTuning
    const dt = Math.min(frameTime, 0.1)
    const feet = this.player.visual.position
    this.camera.getWorldDirection(_forward)
    _right.set(-_forward.z, 0, _forward.x).normalize()
    // Carried at the right hip; raised to shoulder height and forward.
    _hand.copy(feet).addScaledVector(_right, 0.3)
    _hand.y += this.raised ? 1.45 : 0.95
    if (this.raised) _hand.addScaledVector(_forward, 0.35)
    this.glow.position.copy(_hand)

    this.spot.intensity += ((this.raised ? t.spot.intensity : 0) - this.spot.intensity) * (1 - Math.exp(-10 * dt))
    const hit = this.collision?.raycast(this.camera.position, _forward, t.reach + this.camera.position.distanceTo(_hand))
    _aim.copy(this.camera.position).addScaledVector(_forward, hit ? hit.distance : t.reach + 3)
    this.spot.position.copy(_hand)
    this.spot.target.position.copy(_aim)
    this.spot.target.updateMatrixWorld()

    const on = this.spot.intensity / t.spot.intensity
    _dir.subVectors(_aim, _hand).normalize()
    for (const layer of this.layers) {
      const goal = this.alwaysShow?.(layer.mesh.name) ? 1 : on * revealAmount(_hand, _dir, _centre.copy(layer.centre))
      layer.opacity += (goal - layer.opacity) * (1 - Math.exp(-t.reveal.fadeRate * dt))
      ;(layer.mesh.material as MeshStandardMaterial).opacity = layer.opacity
      layer.mesh.visible = layer.opacity > 0.01
      if (layer.opacity > lanternTuning.reveal.counts) this.onReveal?.(layer.mesh.name)
    }
  }

  dispose(): void {
    this.glow.removeFromParent()
    this.spot.removeFromParent()
    this.spot.target.removeFromParent()
    this.glow.dispose()
    this.spot.dispose()
  }
}
