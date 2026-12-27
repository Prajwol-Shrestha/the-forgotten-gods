import { describe, expect, it } from 'vitest'
import { clues, conclusions, doorGates, endings, mainQuest, NAME_MARKERS, type ClueId, type ConclusionDef, type ConclusionId } from '../content/investigation'
import { facts as registry } from '../content/facts'
import { interactables, type InteractableDef } from '../content/interactables'
import { Facts } from './facts'
import { echoSites } from '../content/resonance'
import { npcs, type DialogueNode } from '../content/dialogue'
import { connect, isOverturned, journalQuestions, matchConclusion } from './investigation'

const defs = conclusions as Record<ConclusionId, ConclusionDef>
const ids = Object.keys(conclusions) as ConclusionId[]
const fresh = () => new Facts(registry)
const find = (f: Facts<typeof registry>, ...cs: ClueId[]) => cs.forEach((c) => f.set(`clue.${c}`, true, 'test'))
const ints = Object.values(interactables) as InteractableDef[]

describe('investigation content', () => {
  it('routes are 2–3 known clues, at least two per conclusion, never shared', () => {
    const seen = new Map<string, string>()
    for (const id of ids) {
      expect(defs[id].routes.length, id).toBeGreaterThanOrEqual(2)
      for (const r of defs[id].routes) {
        expect(r.length, `${id} ${r}`).toBeGreaterThanOrEqual(2)
        expect(r.length).toBeLessThanOrEqual(3)
        for (const c of r) expect(c in clues, `${id}: ${c}`).toBe(true)
        const key = [...r].sort().join('+')
        expect(seen.get(key), `${key} reaches ${id} and ${seen.get(key)}`).toBeUndefined()
        seen.set(key, id)
      }
      for (const o of defs[id].overturnedBy ?? []) expect(o in conclusions, `${id} overturnedBy ${o}`).toBe(true)
    }
  })

  it('every clue can be found (an interactable or the lantern)', () => {
    const sources = new Set<string>(ints.map((d) => d.clue).filter(Boolean) as string[])
    sources.add('lantern_names')
    for (const s of Object.values(echoSites)) sources.add(s.clue)
    for (const npc of Object.values(npcs)) for (const n of Object.values(npc.nodes) as DialogueNode[]) for (const e of n.then ?? []) if ('clue' in e) sources.add(e.clue)
    for (const c of Object.keys(clues)) expect(sources.has(c), c).toBe(true)
  })

  it('the sanctuary door can be opened with village clues alone (no soft-lock)', () => {
    const village = new Set(ints.filter((d) => d.zone === 'village').map((d) => d.clue))
    village.add('lantern_names')
    const routes = defs.custodian_beneath.routes.filter((r) => r.every((c) => village.has(c)))
    expect(routes.length).toBeGreaterThanOrEqual(2)
    expect(doorGates.sanctuary).toBeDefined()
  })

  it('quest parts answer real conclusions', () => {
    for (const p of mainQuest.parts) expect(p.answeredBy in conclusions).toBe(true)
  })
})

describe('evidence board', () => {
  it('matches routes order-free, rejects partial and unfound sets', () => {
    expect(matchConclusion(['chisel_marks', 'blank_marker'])).toBe('names_removed')
    expect(matchConclusion(['chisel_marks'])).toBeNull()
    const f = fresh()
    expect(connect(f, ['blank_marker', 'chisel_marks'])).toEqual({ kind: 'none' }) // not found yet
    expect(f.get('board.failed')).toBe(1)
  })

  it('new, then known; misses count toward hints', () => {
    const f = fresh()
    find(f, 'blank_marker', 'chisel_marks', 'letter')
    expect(connect(f, ['blank_marker', 'chisel_marks'])).toEqual({ kind: 'new', id: 'names_removed', tentative: false })
    expect(connect(f, ['chisel_marks', 'blank_marker'])).toEqual({ kind: 'known', id: 'names_removed' })
    expect(journalQuestions(f)[0]!.hintShown).toBe(false)
    connect(f, ['letter', 'chisel_marks'])
    connect(f, ['letter', 'blank_marker'])
    expect(journalQuestions(f)[0]!.hintShown).toBe(false)
    connect(f, ['letter', 'blank_marker', 'chisel_marks'])
    expect(journalQuestions(f)[0]!.hintShown).toBe(true)
  })

  it('plausible-but-wrong is tentative until a later conclusion overturns it', () => {
    const f = fresh()
    find(f, 'chisel_marks', 'ritual_records', 'custodian_journal', 'blank_marker')
    expect(connect(f, ['chisel_marks', 'ritual_records'])).toMatchObject({ kind: 'new', id: 'custodian_concealing', tentative: true })
    expect(isOverturned(f, 'custodian_concealing')).toBe(false)
    connect(f, ['custodian_journal', 'blank_marker'])
    expect(isOverturned(f, 'custodian_concealing')).toBe(true)
  })

  it('sanctuary questions appear once the custodian is followed', () => {
    const f = fresh()
    const n = journalQuestions(f).length
    f.set('conclusion.custodian_beneath', true, 'test')
    expect(journalQuestions(f).length).toBe(n + 3)
  })
})

describe('endings (GDD §17.4)', () => {
  it('need the right conclusions; the funeral needs three names; leaving is always open', () => {
    const f = fresh()
    expect(f.evaluate(endings.leave)).toBe(true)
    expect(f.evaluate(endings.break)).toBe(false)
    f.set('conclusion.memories_to_water', true, 't')
    f.set('conclusion.seal_holds', true, 't')
    f.set('conclusion.never_given_rites', true, 't')
    expect(f.evaluate(endings.break)).toBe(true)
    expect(f.evaluate(endings.contain)).toBe(false)
    NAME_MARKERS.slice(0, 2).forEach((m) => f.set(`name.${m}`, true, 't'))
    expect(f.evaluate(endings.funeral)).toBe(false)
    f.set(`name.${NAME_MARKERS[2]}`, true, 't')
    expect(f.evaluate(endings.funeral)).toBe(false) // nobody to lead the rites yet
    f.set('npc.elder_support', true, 't')
    expect(f.evaluate(endings.funeral)).toBe(true)
  })
})
