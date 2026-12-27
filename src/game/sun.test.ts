import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { snapToTexels, SUN } from './sun'

describe('snapToTexels', () => {
  it('moves the centre by less than a texel and is stable under tiny moves', () => {
    const texel = (2 * SUN.extent) / SUN.mapSize
    const a = snapToTexels(new Vector3(10.0, 0, -5.0), new Vector3())
    const b = snapToTexels(new Vector3(10.0 + texel * 0.1, 0, -5.0), new Vector3())
    expect(a.distanceTo(new Vector3(10, 0, -5))).toBeLessThan(texel * 1.5)
    expect(a.distanceTo(b)).toBeLessThan(1e-9 + texel * 0.11) // either same texel or snaps once
  })
})
