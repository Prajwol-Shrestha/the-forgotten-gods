import { describe, expect, it } from 'vitest'
import { MAX_STEPS, STEP, alphaOf, createClock, planSteps } from './loop'

describe('planSteps', () => {
  it('runs one step per 60 Hz frame', () => {
    const c = createClock()
    let total = 0
    for (let i = 0; i < 60; i++) total += planSteps(c, STEP)
    expect(total).toBe(60)
  })

  it('runs two steps per frame at 30 fps', () => {
    const c = createClock()
    expect(planSteps(c, 1 / 30)).toBe(2)
  })

  it('runs steps on alternate frames at 120 fps and reports alpha', () => {
    const c = createClock()
    expect(planSteps(c, 1 / 120)).toBe(0)
    expect(alphaOf(c)).toBeCloseTo(0.5)
    expect(planSteps(c, 1 / 120)).toBe(1)
    expect(alphaOf(c)).toBeCloseTo(0)
  })

  it('caps catch-up after a freeze and drops the backlog', () => {
    const c = createClock()
    expect(planSteps(c, 3)).toBe(MAX_STEPS)
    expect(c.accumulator).toBe(0)
    expect(c.droppedBacklogs).toBe(1)
    expect(planSteps(c, STEP)).toBe(1)
  })

  it('keeps total simulated time equal to real time when under the cap', () => {
    const c = createClock()
    const frames = [0.016, 0.017, 0.033, 0.008, 0.05, 0.012]
    let steps = 0
    for (const f of frames) steps += planSteps(c, f)
    const real = frames.reduce((a, b) => a + b, 0)
    expect(steps * STEP + c.accumulator).toBeCloseTo(real, 9)
  })

  it('ignores negative frame times', () => {
    const c = createClock()
    expect(planSteps(c, -1)).toBe(0)
    expect(c.accumulator).toBe(0)
  })
})
