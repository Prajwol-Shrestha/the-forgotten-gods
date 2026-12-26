import { describe, expect, it } from 'vitest'
import { EventBus } from './events'
import { Facts, validateFacts, type FactEvents, type FactRegistry } from './facts'

const registry = {
  'clue.a': { type: 'boolean', default: false },
  'clue.b': { type: 'boolean', default: false },
  'clue.c': { type: 'boolean', default: false },
  'trust.elder': { type: 'number', default: 0, min: -3, max: 3 },
  'ending.choice': { type: 'string', default: 'none', options: ['none', 'break', 'contain'] },
} as const satisfies FactRegistry

describe('Facts', () => {
  it('starts at defaults and emits on change with the source', () => {
    const bus = new EventBus<FactEvents<typeof registry>>()
    const seen: string[] = []
    bus.on('fact:changed', (c) => seen.push(`${c.key}:${String(c.previous)}->${String(c.value)}@${c.source}`))
    const f = new Facts(registry, bus)
    expect(f.get('trust.elder')).toBe(0)
    f.set('trust.elder', 2, 'dialogue')
    f.set('trust.elder', 2, 'dialogue') // no-op, no event
    expect(seen).toEqual(['trust.elder:0->2@dialogue'])
    expect(f.sources.get('trust.elder')).toBe('dialogue')
  })

  it('rejects out-of-range and wrong-option values', () => {
    const f = new Facts(registry)
    expect(() => f.set('trust.elder', 9, 'test')).toThrow(/above max/)
    expect(() => f.set('ending.choice', 'flee' as 'none', 'test')).toThrow(/not one of/)
  })

  it('evaluates all/any/not/count conditions', () => {
    const f = new Facts(registry)
    f.set('clue.a', true, 't')
    f.set('clue.c', true, 't')
    f.set('trust.elder', 1, 't')
    expect(f.evaluate({ count: ['clue.a', 'clue.b', 'clue.c'], atLeast: 2 })).toBe(true)
    expect(f.evaluate({ count: ['clue.a', 'clue.b', 'clue.c'], atLeast: 3 })).toBe(false)
    expect(
      f.evaluate({ all: [{ fact: 'trust.elder', op: '>=', value: 1 }, { not: { fact: 'clue.b', op: '==', value: true } }] }),
    ).toBe(true)
    expect(f.evaluate({ any: [{ fact: 'ending.choice', op: '==', value: 'break' }, { fact: 'clue.b', op: '==', value: true }] })).toBe(false)
  })

  it('snapshot/restore round-trips', () => {
    const f = new Facts(registry)
    f.set('clue.b', true, 't')
    const snap = f.snapshot()
    const g = new Facts(registry)
    g.restore(snap)
    expect(g.snapshot()).toEqual(snap)
  })

  it('validateFacts drops unknown, resets bad, defaults missing', () => {
    const { values, warnings } = validateFacts(registry, { 'clue.a': true, 'trust.elder': 'high', 'clue.gone': true })
    expect(values['clue.a']).toBe(true)
    expect(values['trust.elder']).toBe(0)
    expect(values['clue.b']).toBe(false)
    expect(warnings).toEqual(['reset "trust.elder" to default: expected number, got string', 'dropped unknown fact "clue.gone"'])
  })
})

describe('EventBus', () => {
  it('unsubscribes via AbortSignal', () => {
    const bus = new EventBus<{ ping: number }>()
    const ac = new AbortController()
    let n = 0
    bus.on('ping', () => n++, ac.signal)
    bus.emit('ping', 1)
    ac.abort()
    bus.emit('ping', 2)
    expect(n).toBe(1)
    expect(bus.size).toBe(0)
  })
})
