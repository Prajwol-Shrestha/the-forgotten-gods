import { describe, expect, it } from 'vitest'
import { HeightFog } from '../engine/heightFog'
import { sunDirection } from './look'

describe('look', () => {
  it('sun direction: elevation lifts, azimuth 90° points east (+x), 0° north (-z)', () => {
    const east = sunDirection(0, 90)
    expect(east.x).toBeCloseTo(1)
    expect(east.z).toBeCloseTo(0)
    const north = sunDirection(30, 0)
    expect(north.y).toBeCloseTo(0.5)
    expect(north.z).toBeLessThan(0)
    expect(north.length()).toBeCloseTo(1)
  })

  it('height fog encodes density/falloff in three Fog near/far (far < 0 selects height mode)', () => {
    const f = new HeightFog(0xffffff, 0.01, 0.08)
    expect(f.near).toBe(0.01)
    expect(f.far).toBe(-0.08)
    expect(f.density).toBe(0.01)
    expect(f.falloff).toBeCloseTo(0.08)
  })
})
