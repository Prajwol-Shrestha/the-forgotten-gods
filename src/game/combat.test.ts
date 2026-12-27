import { describe, expect, it } from 'vitest'
import { combatTuning, Fighter, hearingRadius } from './combat'

const run = (f: Fighter, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) f.step(1 / 60)
}

describe('combat', () => {
  it('light attack: windup → one strike → recover → idle; costs stamina', () => {
    const f = new Fighter()
    expect(f.tryAttack('light')).toBe(true)
    expect(f.stamina).toBe(100 - combatTuning.light.cost)
    let strikes = 0
    for (let i = 0; i < 60; i++) {
      f.step(1 / 60)
      if (f.struck) strikes++
    }
    expect(strikes).toBe(1)
    expect(f.phase).toBe('idle')
  })

  it('second light within the window is the combo hit', () => {
    const f = new Fighter()
    f.tryAttack('light')
    run(f, 0.5)
    expect(f.tryAttack('light')).toBe(true)
    expect(f.combo).toBe(2)
  })

  it('dodge has i-frames only in its middle', () => {
    const f = new Fighter()
    f.tryDodge()
    expect(f.hurt(10)).toBe(10) // first frame, before i-frames
    run(f, 0.1)
    expect(f.hurt(10)).toBe(0)
    run(f, 0.4)
    expect(f.phase).toBe('idle')
  })

  it('stamina gates actions and regenerates after a delay', () => {
    const f = new Fighter()
    f.stamina = 5
    expect(f.tryAttack('heavy')).toBe(false)
    run(f, 1.5)
    expect(f.stamina).toBeGreaterThan(combatTuning.heavy.cost)
  })

  it('hearing: still is silent, walking is quiet, running and fighting are loud', () => {
    expect(hearingRadius(0, false)).toBe(0)
    expect(hearingRadius(1.6, false)).toBe(combatTuning.hearing.walk)
    expect(hearingRadius(4.4, false)).toBe(combatTuning.hearing.run)
    expect(hearingRadius(0, true)).toBe(combatTuning.hearing.fight)
  })
})
