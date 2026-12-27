import { describe, expect, it } from 'vitest'
import { compass, Strain } from './echo'

describe('echo', () => {
  it('strain locks at 100 and unlocks below 50; decays', () => {
    const s = new Strain()
    s.add(60)
    s.add(60)
    expect(s.value).toBe(100)
    expect(s.locked).toBe(true)
    s.decay(10)
    expect(s.locked).toBe(true)
    s.decay(20)
    expect(s.value).toBeLessThan(50)
    expect(s.locked).toBe(false)
  })

  it('compass words (north = -Z)', () => {
    expect(compass(0, -5)).toBe('north')
    expect(compass(5, 0)).toBe('east')
    expect(compass(-3, 3)).toBe('south-west')
  })
})
