import { Object3D, Ray, Vector3, Raycaster } from 'three'

export interface RayHit {
  distance: number
  /** Surface normal, flipped to face the ray origin. */
  normal: Vector3
}
import { Octree } from 'three/examples/jsm/math/Octree.js'
import { Capsule } from 'three/examples/jsm/math/Capsule.js'

/** Layer that marks meshes as collision geometry (COL_* objects). */
export const COLLISION_LAYER = 1
const DOWN = new Vector3(0, -1, 0)

export interface Contact {
  normal: Vector3
  depth: number
}

/**
 * three's Octree pads its root box only on the min side, so surfaces lying exactly
 * on the max bounds (e.g. the highest platform) are skipped by ray queries.
 * Found in the Stage 2a collision test; padding the max side fixes it.
 */
class PaddedOctree extends Octree {
  override calcBox(): this {
    super.calcBox()
    this.box?.max.addScalar(0.01)
    return this
  }
}

/**
 * Static-world collision built from COL_* meshes (three.js Octree).
 * Architecture §8.1; Stage 2a decides whether this is good enough.
 */
export class CollisionWorld {
  private readonly octree = new PaddedOctree()
  private readonly ray = new Ray()

  private readonly picker = new Raycaster()

  constructor(private readonly root: Object3D) {
    this.octree.layers.set(COLLISION_LAYER)
    this.octree.fromGraphNode(root)
    this.picker.layers.set(COLLISION_LAYER)
  }

  /**
   * Walking surface (COL_ `surface` property) straight below `origin`, for footsteps.
   * Slower than the octree (per-mesh raycast); call a few times a second, not per step.
   */
  surfaceAt(origin: Vector3, maxDown = 1.5): string | null {
    this.picker.set(origin, DOWN)
    this.picker.far = maxDown
    for (const hit of this.picker.intersectObject(this.root, true)) {
      const s = hit.object.userData.surface
      if (typeof s === 'string') return s
    }
    return null
  }

  /** Deepest-resolution push-out for a capsule, or null if it is free. */
  capsuleContact(capsule: Capsule): Contact | null {
    const hit = this.octree.capsuleIntersect(capsule)
    return hit ? { normal: hit.normal, depth: hit.depth } : null
  }

  /** First surface along a ray within maxDistance, or null. */
  raycast(origin: Vector3, direction: Vector3, maxDistance: number): RayHit | null {
    this.ray.set(origin, direction)
    const hit = this.octree.rayIntersect(this.ray)
    if (!hit || hit.distance > maxDistance) return null
    const normal = hit.triangle.getNormal(new Vector3())
    if (normal.dot(direction) > 0) normal.negate()
    return { distance: hit.distance, normal }
  }
}

/** Marks a mesh (and its children) as collision geometry. */
export function markCollision(object: Object3D): Object3D {
  object.traverse((o) => o.layers.enable(COLLISION_LAYER))
  return object
}
