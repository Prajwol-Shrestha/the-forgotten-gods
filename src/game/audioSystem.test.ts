import { Box3, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { ambienceAt, strideFor } from './audioSystem'

const box = (x: number, z: number, s: number) => new Box3(new Vector3(x - s, -5, z - s), new Vector3(x + s, 5, z + s))
const env = { background: 0, fog: [1, 2] as [number, number], ambience: 'wind' as const, interiorAmbience: 'interior' as const }

describe('audio rules', () => {
  it('strides lengthen from walk to run', () => {
    expect(strideFor(1.4, 1.4, 4.2)).toBeCloseTo(0.75)
    expect(strideFor(4.2, 1.4, 4.2)).toBeCloseTo(1.2)
    expect(strideFor(9, 1.4, 4.2)).toBeCloseTo(1.2)
  })

  it('ambience: trigger beats interior beats zone default', () => {
    const triggers = [{ id: 'lake', box: box(10, 0, 3), ambience: 'lake' }]
    const volumes = [{ id: 'house', box: box(0, 0, 2), profile: 'interior' }, { id: 'lake_hut', box: box(10, 0, 1), profile: 'interior' }]
    expect(ambienceAt(new Vector3(30, 0, 0), env, triggers, volumes)).toBe('wind')
    expect(ambienceAt(new Vector3(0, 0, 0), env, triggers, volumes)).toBe('interior')
    expect(ambienceAt(new Vector3(10, 0, 0), env, triggers, volumes)).toBe('lake')
    expect(ambienceAt(new Vector3(0, 0, 0), { ...env, interiorAmbience: undefined }, triggers, volumes)).toBe('wind')
  })
})
