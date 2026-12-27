import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { revealAmount } from './lantern'

const from = new Vector3(0, 1.5, 0)
const north = new Vector3(0, 0, -1)

describe('revealAmount', () => {
  it('reveals fully when close and in the beam', () => {
    expect(revealAmount(from, north, new Vector3(0, 1.5, -1))).toBeCloseTo(1)
  })
  it('fades with distance and is gone out of range', () => {
    const mid = revealAmount(from, north, new Vector3(0, 1.5, -2.4))
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(1)
    expect(revealAmount(from, north, new Vector3(0, 1.5, -3.5))).toBe(0)
  })
  it('reveals nothing outside the beam', () => {
    expect(revealAmount(from, north, new Vector3(1.2, 1.5, -0.6))).toBe(0)
    expect(revealAmount(from, north, new Vector3(0, 1.5, 1))).toBe(0)
  })
})
