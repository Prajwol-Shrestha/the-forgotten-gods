import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Fog,
  GridHelper,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
} from 'three'
import { CollisionWorld, markCollision } from '../engine/collision'
import type { ZoneBuilder } from '../game/runtime'

/**
 * Stage 2b test course (greybox). Built in code because Blender isn't installed
 * here; every solid is named COL_* to mirror the Blender convention.
 * Layout (metres, spawn at z = +10 looking toward -Z):
 *   stairs (0.15 / 0.25 / 0.40 m steps) left · ramps (20° / 30° / 40°) right ·
 *   raised ledge centre · doorway → narrow corridor → low-ceiling room back-left ·
 *   furniture clutter back-centre · uneven terrain back-right · pillars every 5 m.
 */
/** Dev-panel teleport points: [name, x, z], all facing -Z. */
export const testStations: ReadonlyArray<readonly [string, number, number]> = [
  ['spawn', 0, 10],
  ['stairs', -8, 0],
  ['ramps', 8, 0],
  ['ledge', 0, -8],
  ['doorway + corridor', -8, -13],
  ['low-ceiling room', -8, -24],
  ['clutter', 4, -15],
  ['uneven terrain', 17, -12],
]

export const buildTestCourse: ZoneBuilder = (disposer) => {
  const root = new Group()
  root.name = 'zone_test_course'
  const mat = (color: number) => new MeshStandardMaterial({ color, roughness: 0.9 })
  const M = {
    ground: mat(0x6f7a5e),
    stone: mat(0x9a958c),
    wood: mat(0x8a6a4a),
    ok: mat(0x7fa36b),
    warn: mat(0xc9a64b),
    block: mat(0xb0574a),
    wall: mat(0xb8b0a2),
    pillar: mat(0x575c66),
  }

  const solid = (name: string, mesh: Mesh) => {
    mesh.name = `COL_${name}`
    mesh.castShadow = true
    mesh.receiveShadow = true
    markCollision(mesh)
    root.add(mesh)
    return mesh
  }
  const box = (name: string, m: MeshStandardMaterial, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const mesh = new Mesh(new BoxGeometry(w, h, d), m)
    mesh.position.set(x, y, z)
    return solid(name, mesh)
  }
  const cylinder = (name: string, m: MeshStandardMaterial, r: number, h: number, x: number, y: number, z: number, lying = false) => {
    const mesh = new Mesh(new CylinderGeometry(r, r, h, 16), m)
    mesh.position.set(x, y, z)
    if (lying) mesh.rotation.z = Math.PI / 2
    return solid(name, mesh)
  }

  // Ground and pace grid.
  box('ground', M.ground, 120, 1, 120, 0, -0.5, 0)
  const grid = new GridHelper(120, 120, 0x4d5642, 0x5d6750)
  grid.position.y = 0.01
  root.add(grid)

  // Stairs: walk up toward -Z from z = -2.
  const stairs = (name: string, x: number, rise: number, count: number, m: MeshStandardMaterial) => {
    const depth = 0.32
    for (let i = 0; i < count; i++) {
      const h = rise * (i + 1)
      box(`${name}_${i}`, m, 2, h, depth, x, h / 2, -2 - depth * (i + 0.5))
    }
    const top = rise * count
    box(`${name}_top`, m, 2, top, 2, x, top / 2, -2 - depth * count - 1)
  }
  stairs('stairs_15cm', -12, 0.15, 8, M.ok)
  stairs('stairs_25cm', -8, 0.25, 5, M.warn)
  stairs('stairs_40cm', -4, 0.4, 3, M.block)

  // Ramps rising toward -Z; low end at z = -2.
  const ramp = (name: string, x: number, deg: number, m: MeshStandardMaterial) => {
    const a = (deg * Math.PI) / 180
    const L = 6
    const th = 0.3
    const mesh = new Mesh(new BoxGeometry(2.5, th, L), m)
    mesh.rotation.x = a
    mesh.position.set(x, (L / 2) * Math.sin(a) - (th / 2) * Math.cos(a), -2 - ((th / 2) * Math.sin(a) + (L / 2) * Math.cos(a)))
    solid(name, mesh)
  }
  ramp('ramp_20', 4, 20, M.ok)
  ramp('ramp_30', 8, 30, M.warn)
  ramp('ramp_40', 12, 40, M.block)

  // Raised ledge with stairs up from the +Z side; drop off the other sides.
  box('ledge', M.stone, 4, 1.5, 4, 0, 0.75, -12)
  for (let i = 0; i < 6; i++) box(`ledge_step_${i}`, M.stone, 1.6, 0.25 * (i + 1), 0.32, 0, 0.125 * (i + 1), -10 + 0.32 * (6 - i) - 0.16)

  // Wall with a 0.9 m doorway at x = -8, z = -16.
  const wz = -16
  box('wall_left', M.wall, 5.55, 3, 0.3, -8 - 0.45 - 2.775, 1.5, wz)
  box('wall_right', M.wall, 5.55, 3, 0.3, -8 + 0.45 + 2.775, 1.5, wz)
  box('wall_lintel', M.wall, 0.9, 0.9, 0.3, -8, 2.55, wz)

  // Narrow corridor (1.0 m wide), roofed for its second half.
  const cl = 8
  const cz = wz - 0.15 - cl / 2
  box('corridor_w', M.wall, 0.3, 2.6, cl, -8 - 0.65, 1.3, cz)
  box('corridor_e', M.wall, 0.3, 2.6, cl, -8 + 0.65, 1.3, cz)
  box('corridor_roof', M.wall, 1.6, 0.2, cl / 2, -8, 2.5, cz - cl / 4)

  // Low-ceiling room (4 x 4 m interior, ceiling 2.2 m) at the corridor's end.
  const rz = wz - 0.15 - cl - 2.15
  box('room_n', M.wall, 4.6, 2.4, 0.3, -8, 1.2, rz - 2.15)
  box('room_w', M.wall, 0.3, 2.4, 4, -10.15, 1.2, rz)
  box('room_e', M.wall, 0.3, 2.4, 4, -5.85, 1.2, rz)
  box('room_s_w', M.wall, 1.55, 2.4, 0.3, -9.375, 1.2, rz + 2.15)
  box('room_s_e', M.wall, 1.55, 2.4, 0.3, -6.625, 1.2, rz + 2.15)
  box('room_ceiling', M.wall, 4.6, 0.2, 4.6, -8, 2.3, rz)
  box('table', M.wood, 1.2, 0.75, 0.8, -8.3, 0.375, rz - 0.4)
  box('chair_a', M.wood, 0.45, 0.45, 0.45, -9.2, 0.225, rz - 0.4)
  box('chair_b', M.wood, 0.45, 0.45, 0.45, -7.4, 0.225, rz + 0.3)
  box('shelf', M.wood, 1.8, 1.8, 0.4, -8, 0.9, rz - 1.8)
  box('crate_room', M.wood, 0.9, 0.9, 0.9, -9.4, 0.45, rz + 1.2)
  cylinder('barrel_room', M.wood, 0.35, 0.9, -6.6, 0.45, rz - 1.2)

  // Outdoor clutter.
  const clutter: Array<[number, number, number, number]> = [
    [2, -18, 0.9, 0.9], [3.2, -19.5, 0.6, 0.6], [5, -17.5, 1.2, 0.7], [6.5, -20, 0.9, 1.4], [4, -22, 0.5, 0.5], [7.5, -23, 1, 1],
  ]
  clutter.forEach(([x, z, s, h], i) => box(`crate_${i}`, M.wood, s, h, s, x, h / 2, z))
  cylinder('barrel_a', M.wood, 0.35, 0.9, 2.8, 0.45, -21)
  cylinder('barrel_b', M.wood, 0.35, 0.9, 5.8, 0.45, -21.6)
  cylinder('log', M.wood, 0.25, 3, 3.5, 0.25, -24.5, true)

  // Uneven terrain patch (heights fade to 0 at the edges).
  const terrain = new PlaneGeometry(14, 14, 28, 28)
  terrain.rotateX(-Math.PI / 2)
  const pos = terrain.attributes.position!
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const fade = Math.max(0, 1 - Math.max(Math.abs(x), Math.abs(z)) / 7)
    const h = (Math.sin(x * 0.9) * Math.cos(z * 0.7) * 0.5 + Math.sin(x * 2.3 + z * 1.7) * 0.12 + 0.3) * fade
    pos.setY(i, Math.max(0, h))
  }
  terrain.computeVertexNormals()
  const terrainMesh = new Mesh(terrain, M.ground)
  terrainMesh.position.set(17, 0.005, -20)
  solid('terrain', terrainMesh)

  // Pace pillars every 5 m along both sides.
  for (let z = 20; z >= -40; z -= 5) {
    box(`pillar_w_${z}`, M.pillar, 0.6, 6, 0.6, -25, 3, z)
    box(`pillar_e_${z}`, M.pillar, 0.6, 6, 0.6, 25, 3, z)
  }

  // Lighting and atmosphere.
  const hemi = new HemisphereLight(0xc9d8e8, 0x5a5040, 1.1)
  const sun = new DirectionalLight(new Color(0xfff1dc), 2.2)
  sun.position.set(18, 30, 12)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  const s = sun.shadow.camera
  s.left = -45; s.right = 45; s.top = 45; s.bottom = -45; s.near = 1; s.far = 100
  sun.shadow.bias = -0.0004
  root.add(hemi, sun, sun.target)

  disposer.trackObject(root)
  disposer.track(() => sun.shadow.dispose())

  return {
    id: 'test_course',
    root,
    collision: new CollisionWorld(root),
    spawn: new Vector3(0, 0.05, 10),
    spawnFacing: 0,
    fog: new Fog(0x9fb3c8, 35, 130),
  }
}
