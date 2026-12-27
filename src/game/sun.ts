import { Matrix4, Vector3, type DirectionalLight } from 'three'
import type { System, Zone } from './runtime'

/** Shadow box half-size (m), map resolution and light distance: ~2.9 cm per texel. */
export const SUN = { extent: 30, mapSize: 2048, distance: 110, direction: new Vector3(54, 90, 36).normalize() }

const _basis = new Matrix4()
const _inverse = new Matrix4()
const _local = new Vector3()
const ORIGIN = new Vector3()
const UP = new Vector3(0, 1, 0)

/**
 * Centres the sun's shadow box on `centre`, snapped to whole shadow-map texels in
 * light space so shadow edges don't shimmer as the traveller moves. Returns the
 * snapped centre (written into `out`).
 */
export function snapToTexels(centre: Vector3, out: Vector3, s = SUN): Vector3 {
  _basis.lookAt(s.direction, ORIGIN, UP) // rotation only: light space axes
  _inverse.copy(_basis).transpose()
  _local.copy(centre).applyMatrix4(_inverse)
  const texel = (2 * s.extent) / s.mapSize
  _local.x = Math.round(_local.x / texel) * texel
  _local.y = Math.round(_local.y / texel) * texel
  return out.copy(_local).applyMatrix4(_basis)
}

const _snapped = new Vector3()

/** Keeps the outdoor sun's shadow box on the traveller. */
export class SunSystem implements System {
  readonly name = 'sun'
  private sun: DirectionalLight | undefined

  constructor(private readonly target: () => Vector3) {}

  enterZone(zone: Zone): void {
    this.sun = zone.sun
  }

  exitZone(): void {
    this.sun = undefined
  }

  render(): void {
    if (!this.sun) return
    snapToTexels(this.target(), _snapped)
    this.sun.target.position.copy(_snapped)
    this.sun.position.copy(_snapped).addScaledVector(SUN.direction, SUN.distance)
    this.sun.target.updateMatrixWorld()
  }
}
