import { describe, expect, it } from 'vitest'
import { facts as registry } from '../content/facts'
import { doorGates } from '../content/investigation'
import { DialogueRunner } from './dialogue'
import { Facts } from './facts'

const fresh = () => new Facts(registry)
const pick = (r: DialogueRunner, text: string) => {
  const v = r.view()!
  const i = v.choices.findIndex((c) => c.startsWith(text))
  expect(i, `choice "${text}" in ${JSON.stringify(v.choices)}`).toBeGreaterThanOrEqual(0)
  return r.choose(i)
}

describe('dialogue runner', () => {
  it('custodian: denial → caught with evidence → account → support (if never accused)', () => {
    const f = fresh()
    const r = new DialogueRunner(f)
    r.start('custodian')
    expect(r.view()!.choices).not.toContain('[Present evidence]')
    pick(r, 'Has anyone')
    expect(f.get('clue.custodian_denies')).toBe(true)
    pick(r, 'Something else')
    pick(r, '[Present evidence]')
    f.set('clue.mud_robes', true, 't')
    expect(r.view()!.present!.map((c) => c.id)).toContain('custodian_denies')
    r.present('mud_robes')
    expect(r.current).toBe('caught')
    pick(r, 'Tell me')
    expect(f.get('clue.custodian_confession')).toBe(true)
    expect(f.get('trust.custodian')).toBe(1)
    f.set('conclusion.never_given_rites', true, 't')
    expect(r.start('custodian')).not.toBeNull()
    pick(r, 'They could still')
    expect(f.get('npc.custodian_support')).toBe(true)
  })

  it('custodian: a public accusation costs trust and support', () => {
    const f = fresh()
    const r = new DialogueRunner(f)
    f.set('clue.custodian_denies', true, 't')
    r.start('custodian')
    pick(r, '[Present evidence]')
    r.present('ritual_records')
    expect(pick(r, 'You did this')).not.toBeNull()
    expect(f.get('trust.custodian')).toBe(-2)
    f.set('clue.custodian_confession', true, 't')
    f.set('conclusion.never_given_rites', true, 't')
    r.start('custodian')
    expect(r.view()!.choices.some((c) => c.startsWith('They could still'))).toBe(false)
  })

  it('wrong evidence gets a mild answer; cancel returns to the opening', () => {
    const f = fresh()
    const r = new DialogueRunner(f)
    r.start('elder')
    pick(r, '[Present evidence]')
    r.present('letter')
    expect(r.current).toBe('dismiss')
    pick(r, 'Something else')
    pick(r, '[Present evidence]')
    r.present(null)
    expect(r.current).toBe('greet')
  })

  it('hunter: trust opens the hidden path, which opens the sanctuary door', () => {
    const f = fresh()
    const r = new DialogueRunner(f)
    expect(f.evaluate(doorGates.sanctuary!.when)).toBe(false)
    r.start('hunter')
    pick(r, 'Anything strange')
    pick(r, 'Something else')
    pick(r, '[Present evidence]')
    r.present('shredded_nets')
    expect(f.get('trust.hunter')).toBe(1)
    r.start('hunter')
    pick(r, 'Is there another way')
    expect(f.evaluate(doorGates.sanctuary!.when)).toBe(true)
  })

  it('trust is clamped to its range', () => {
    const f = fresh()
    const r = new DialogueRunner(f)
    for (let i = 0; i < 3; i++) {
      f.set('clue.custodian_denies', true, 't')
      f.set('npc.custodian_accused', false, 't')
      r.start('custodian')
      pick(r, '[Present evidence]')
      r.present('mud_robes')
      pick(r, 'You did this')
    }
    expect(f.get('trust.custodian')).toBe(-3)
  })
})
