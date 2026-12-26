import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { interactables } from '../content/interactables'
import { zones } from '../content/zones'
import { pickFocus } from './interaction'

const chest = new Vector3(0, 1.1, 0)
const north = new Vector3(0, 0, -1)
const see = () => true
const c = (id: string, x: number, y: number, z: number) => ({ id, position: new Vector3(x, y, z) })

describe('pickFocus', () => {
  it('prefers what is in front over what is closer but off to the side', () => {
    expect(pickFocus(chest, north, [c('side', 1.0, 1, -0.3), c('ahead', 0.1, 1, -2.2)], see)).toBe('ahead')
  })

  it('ignores objects out of range, behind, or hidden by walls', () => {
    expect(pickFocus(chest, north, [c('far', 0, 1, -3.5)], see)).toBeNull()
    expect(pickFocus(chest, north, [c('behind', 0, 1, 1.5)], see)).toBeNull()
    expect(pickFocus(chest, north, [c('walled', 0, 1, -1.5)], () => false)).toBeNull()
  })

  it('does not penalise objects at foot or head height', () => {
    expect(pickFocus(chest, north, [c('low', 0, 0.1, -1.2), c('level', 1.3, 1.1, -1.2)], see)).toBe('low')
  })

  it('between two objects straight ahead, the nearer wins', () => {
    expect(pickFocus(chest, north, [c('far', 0, 1, -2.6), c('near', 0, 1, -1.0)], see)).toBe('near')
  })
})

describe('interactable content', () => {
  it('every entry names a catalogued zone', () => {
    for (const [id, def] of Object.entries(interactables)) expect(Object.keys(zones), id).toContain(def.zone)
  })
})
