import { describe, expect, it } from 'vitest'
import { BoxGeometry, Group, Mesh, Vector3 } from 'three'
import { CollisionWorld, markCollision } from './collision'

function box(w: number, h: number, d: number, x: number, y: number, z: number): Mesh {
  const m = new Mesh(new BoxGeometry(w, h, d))
  m.position.set(x, y, z)
  return m
}

describe('CollisionWorld', () => {
  it('ignores meshes not marked as collision', () => {
    const g = new Group()
    g.add(box(10, 1, 10, 0, -0.5, 0))
    const w = new CollisionWorld(g)
    expect(w.raycast(new Vector3(0, 2, 0), new Vector3(0, -1, 0), 10)).toBeNull()
  })

  it('hits a surface lying exactly on the octree max bounds (regression)', () => {
    const g = new Group()
    g.add(markCollision(box(100, 1, 100, 0, -0.5, 0)), markCollision(box(4, 1.5, 2, 0, 0.75, 0)))
    const w = new CollisionWorld(g)
    const hit = w.raycast(new Vector3(0.5, 3, 0.3), new Vector3(0, -1, 0), 10)
    expect(hit?.distance).toBeCloseTo(1.5)
    expect(hit?.normal.y).toBeCloseTo(1)
  })
})
