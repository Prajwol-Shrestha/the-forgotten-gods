import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { Vector3 } from 'three'
import { Disposer } from '../engine/disposer'
import type { LevelIssue } from '../engine/level'
import { zones } from '../content/zones'
import { zoneBuilder } from './zoneLoader'

/** Runs the real binder on Blender exports through a stub cache (no network). */
async function load(path: string) {
  const b = readFileSync(path)
  const gltf = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, '')
  const refs = { n: 0 }
  const cache = { acquire: async () => (refs.n++, gltf as GLTF), release: () => void refs.n-- }
  let issues: LevelIssue[] = []
  const disposer = new Disposer()
  const zone = await zoneBuilder('test_course', cache, (i) => (issues = i), { ...zones.test_course })(disposer)
  return { zone, issues, disposer, refs }
}

describe('zoneBuilder', () => {
  it('binds the test course: spawns, camera volumes, collision, no issues', async () => {
    const { zone, issues, disposer, refs } = await load('public/assets/zones/test_course.glb')
    expect(issues).toEqual([])
    expect(zone.spawn.distanceTo(new Vector3(0, 0.05, 10))).toBeLessThan(1e-3)
    expect([...zone.spawns.keys()]).toContain('room')
    expect(zone.cameraVolumes.map((c) => c.id).sort()).toEqual(['corridor_roofed', 'room'])
    expect(zone.triggers).toEqual([])
    expect(zone.collision.raycast(new Vector3(0, 5, 10), new Vector3(0, -1, 0), 10)?.distance).toBeCloseTo(5, 2)
    let colVisible = 0
    zone.root.traverse((o) => { if (o.name.startsWith('COL_') && o.visible) colVisible++ })
    expect(colVisible).toBe(0)
    let drawMeshes = 0
    zone.root.traverse((o) => { if ((o as { isMesh?: boolean }).isMesh && o.visible) drawMeshes++ })
    expect(drawMeshes).toBeLessThanOrEqual(24) // merged per material and 32 m cell (culling); ~90 visual meshes merged per material
    expect(refs.n).toBe(1)
    disposer.dispose()
    expect(refs.n).toBe(0)
  })

  it('disables and marks broken hooks but still loads', async () => {
    const { zone, issues } = await load('src/engine/__fixtures__/broken_zone.glb')
    expect(issues.filter((i) => i.severity === 'error').length).toBeGreaterThan(5)
    const markers: string[] = []
    zone.root.traverse((o) => { if (o.name.startsWith('broken:')) markers.push(o.name) })
    expect(markers).toEqual(expect.arrayContaining(['broken:INTR_portrait', 'broken:INT_Portrait', 'broken:TRIG_door', 'broken:CAM_hall', 'broken:INT_bowl.001']))
    expect(zone.cameraVolumes).toEqual([]) // CAM_hall was broken, so not bound
  })
})

describe('merge cells', () => {
  it('buckets by 48 m cell; oversize meshes share one bucket', async () => {
    const { mergeCell } = await import('./zoneLoader')
    expect(mergeCell(5, 5, 3)).toBe('0,0')
    expect(mergeCell(-5, 50, 3)).toBe('-1,1')
    expect(mergeCell(0, 0, 80)).toBe('big')
  })
})
