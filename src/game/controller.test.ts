import { describe, expect, it } from 'vitest'
import { BoxGeometry, Group, Mesh, Vector3 } from 'three'
import { CollisionWorld, markCollision } from '../engine/collision'
import { CharacterController, movementTuning, type MoveInput } from './controller'

const DT = 1 / 60

function box(w: number, h: number, d: number, x: number, y: number, z: number, rotX = 0): Mesh {
  const m = new Mesh(new BoxGeometry(w, h, d))
  m.position.set(x, y, z)
  m.rotation.x = rotX
  markCollision(m)
  return m
}

function world(...meshes: Mesh[]): CollisionWorld {
  const g = new Group()
  g.add(box(100, 1, 100, 0, -0.5, 0), ...meshes)
  return new CollisionWorld(g)
}

function run(c: CharacterController, input: MoveInput, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) c.step(input, DT)
}

const FORWARD: MoveInput = { x: 0, z: -1, run: false }
const RUN_FORWARD: MoveInput = { x: 0, z: -1, run: true }
const IDLE: MoveInput = { x: 0, z: 0, run: false }

function spawn(w: CollisionWorld, x = 0, y = 0.5, z = 0): CharacterController {
  const c = new CharacterController(w, { ...movementTuning })
  c.teleport(new Vector3(x, y, z))
  run(c, IDLE, 0.5)
  return c
}

describe('CharacterController', () => {
  it('falls onto the ground and becomes grounded', () => {
    const c = spawn(world(), 0, 3)
    run(c, IDLE, 1)
    expect(c.grounded).toBe(true)
    expect(c.position.y).toBeCloseTo(0, 2)
  })

  it('reaches walk speed and stops when input stops', () => {
    const c = spawn(world())
    run(c, FORWARD, 1)
    expect(c.speed).toBeCloseTo(movementTuning.walkSpeed, 1)
    run(c, IDLE, 1)
    expect(c.speed).toBeLessThan(0.01)
  })

  it('slows into a pivot when reversing instead of skating backwards', () => {
    const c = spawn(world())
    run(c, FORWARD, 1)
    let minSpeed = Infinity
    for (let i = 0; i < 60; i++) {
      c.step({ x: 0, z: 1, run: false }, DT)
      minSpeed = Math.min(minSpeed, c.speed)
    }
    expect(minSpeed).toBeLessThan(movementTuning.walkSpeed * 0.4)
    expect(c.velocity.z).toBeGreaterThan(movementTuning.walkSpeed * 0.9)
    expect(Math.abs(Math.cos(c.facing))).toBeCloseTo(1, 2) // now faces +Z
  })

  it('takes a moment to stop (momentum)', () => {
    const c = spawn(world())
    run(c, FORWARD, 1)
    const z0 = c.position.z
    run(c, IDLE, 1)
    expect(z0 - c.position.z).toBeGreaterThan(0.1)
  })

  it('is stopped by a wall', () => {
    const c = spawn(world(box(10, 3, 0.2, 0, 1.5, -3)))
    run(c, RUN_FORWARD, 3)
    expect(c.position.z).toBeGreaterThan(-3 + 0.1 + movementTuning.radius - 0.02)
  })

  it('does not tunnel through a thin wall at run speed', () => {
    const c = spawn(world(box(10, 3, 0.05, 0, 1.5, -3)))
    run(c, RUN_FORWARD, 3)
    expect(c.position.z).toBeGreaterThan(-3)
  })

  it('climbs a step lower than stepHeight', () => {
    const c = spawn(world(box(4, 0.25, 4, 0, 0.125, -3)))
    run(c, FORWARD, 1.5)
    expect(c.position.y).toBeCloseTo(0.25, 2)
    expect(c.grounded).toBe(true)
  })

  it('is blocked by a step higher than stepHeight', () => {
    const c = spawn(world(box(4, 0.45, 4, 0, 0.225, -3)))
    run(c, FORWARD, 3)
    expect(c.position.y).toBeLessThan(0.05)
  })

  it('stands on a 30° ramp without sliding', () => {
    const c = spawn(world(box(4, 0.2, 8, 0, 0, -1.4, (30 * Math.PI) / 180)))
    run(c, FORWARD, 1.2)
    run(c, IDLE, 0.5)
    const p = c.position.clone()
    run(c, IDLE, 2)
    expect(c.grounded).toBe(true)
    expect(c.position.distanceTo(p)).toBeLessThan(0.01)
  })

  it('climbs a 30° ramp but not a 45° ramp', () => {
    const gentle = spawn(world(box(4, 0.2, 8, 0, 0, -1.4, (30 * Math.PI) / 180)))
    run(gentle, FORWARD, 2)
    expect(gentle.position.y).toBeGreaterThan(0.6)
    const steep = spawn(world(box(4, 0.2, 8, 0, 0, -1.4, (45 * Math.PI) / 180)))
    run(steep, FORWARD, 2)
    expect(steep.position.y).toBeLessThan(0.4)
  })

  it('stays grounded walking down stairs', () => {
    const steps = [0, 1, 2].map((i) => box(4, 0.9 - i * 0.3, 0.5, 0, (0.9 - i * 0.3) / 2, 0.25 - i * 0.5))
    const c = spawn(world(box(4, 1.2, 4, 0, 0.6, 2.5), ...steps), 0, 1.7, 2)
    let airborneSteps = 0
    for (let i = 0; i < 180; i++) {
      c.step(FORWARD, DT)
      if (!c.grounded) airborneSteps++
    }
    expect(c.position.y).toBeCloseTo(0, 1)
    expect(airborneSteps).toBeLessThan(5)
  })

  it('drops off a ledge and lands', () => {
    const c = spawn(world(box(4, 1.5, 2, 0, 0.75, 0)), 0, 2, 0)
    expect(c.position.y).toBeCloseTo(1.5, 2)
    run(c, FORWARD, 2)
    expect(c.grounded).toBe(true)
    expect(c.position.y).toBeCloseTo(0, 2)
  })

  it('stops at a low ceiling edge instead of passing through', () => {
    const c = spawn(world(box(10, 1, 10, 0, 1.4, -6)))
    run(c, FORWARD, 3)
    expect(c.position.z).toBeGreaterThan(-1.1)
  })
})
