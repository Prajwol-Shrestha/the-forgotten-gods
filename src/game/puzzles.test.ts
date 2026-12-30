import { describe, expect, it } from 'vitest'
import { epilogue, roadExitDestination } from '../content/endings'
import { facts as registry } from '../content/facts'
import { clues, endings } from '../content/investigation'
import { markSources, MARKS, PROCESSION } from '../content/resonance'
import { Facts, type FactValues } from './facts'
import { marksSolved, sluiceSolved } from './puzzles'

describe('sanctuary puzzles', () => {
  it('marks door needs the procession order; every mark can be found', () => {
    expect(marksSolved([...PROCESSION])).toBe(true)
    expect(marksSolved([...PROCESSION].reverse())).toBe(false)
    expect(marksSolved([null, ...PROCESSION.slice(1)])).toBe(false)
    const found = new Set(Object.values(markSources).flat())
    for (const m of MARKS) expect(found.has(m), m).toBe(true)
    expect(new Set(PROCESSION).size).toBe(MARKS.length)
  })

  it('the shore Echo text states the procession order the door expects', () => {
    const order = PROCESSION.map((m) => m.replace('_', ' ')).join(', ')
    expect(clues.echo_procession.text).toContain(order)
  })

  it('sluice drains only with the right gate setting', () => {
    expect(sluiceSolved({ lake: false, well: true, pool: true })).toBe(true)
    expect(sluiceSolved({ lake: true, well: true, pool: true })).toBe(false)
  })
})

describe('endings, facts-level playthroughs (systems §14b)', () => {
  const play = (setup: (f: Facts<typeof registry>) => void) => {
    const f = new Facts(registry)
    setup(f)
    return f
  }
  const snap = (f: Facts<typeof registry>) => f.snapshot() as FactValues<typeof registry>

  it('A: break the rite', () => {
    const f = play((f) => {
      f.set('conclusion.memories_to_water', true, 't')
      f.set('conclusion.seal_holds', true, 't')
    })
    expect(f.evaluate(endings.break)).toBe(true)
    expect(epilogue('break', snap(f)).title).toMatch(/seal/)
  })

  it('B: contain the rite seals the sanctuary', () => {
    const f = play((f) => {
      f.set('conclusion.memories_to_water', true, 't')
      f.set('conclusion.forgetting_travels', true, 't')
    })
    expect(f.evaluate(endings.contain)).toBe(true)
  })

  it('C: the funeral scales with names and names its leader', () => {
    const f = play((f) => {
      f.set('conclusion.memories_to_water', true, 't')
      f.set('conclusion.never_given_rites', true, 't')
      f.set('npc.custodian_support', true, 't')
      for (const m of ['marker_0_0', 'marker_0_1', 'marker_0_2', 'marker_0_3'] as const) f.set(`name.${m}`, true, 't')
    })
    expect(f.evaluate(endings.funeral)).toBe(true)
    const e = epilogue('funeral', snap(f))
    expect(e.paragraphs.join(' ')).toContain('The custodian leads')
    expect(e.paragraphs.join(' ')).toContain('4 of the drowned')
    f.set('name.marker_0_4', true, 't')
    f.set('name.marker_1_0', true, 't')
    expect(epilogue('funeral', snap(f)).paragraphs.join(' ')).toContain('Every one')
  })

  it('D: leaving is always possible', () => {
    expect(new Facts(registry).evaluate(endings.leave)).toBe(true)
    expect(epilogue('leave', snap(new Facts(registry))).title).toBe('The road')
  })

  it('travel handoff: the road leads to Kethven once Mission 1 has any ending', () => {
    expect(roadExitDestination('')).toBe('leave')
    for (const e of ['break', 'contain', 'funeral', 'leave'] as const) expect(roadExitDestination(e)).toBe('kethven')
    expect(new Facts(registry).get('m2.arrived')).toBe(false)
  })
})
