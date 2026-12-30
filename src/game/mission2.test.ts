import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { facts as registry, type GameFacts } from '../content/facts'
import { interactables, type InteractableDef } from '../content/interactables'
import {
  clues,
  conclusions,
  m2Endings,
  mainQuest2,
  type ClueId,
  type ConclusionDef,
  type ConclusionId,
  type Ending2,
} from '../content/investigation'
import { RITE_SOLUTION, RITE_STEPS, riteSolved } from '../content/mission2'
import { echoSites } from '../content/resonance'
import { npcs, type DialogueNode, type NpcDef, type NpcId } from '../content/dialogue'
import { epilogue2, kethvenArrival, morhalState } from '../content/endings'
import { glbJson, nodesFromGltf } from '../engine/level'
import { Facts, type FactValues } from './facts'
import { connect, isOverturned, journalQuestions, journalSections } from './investigation'
import { PuzzleSystem, solveRite } from './puzzles'
import { DialogueRunner } from './dialogue'
import { Group } from 'three'
import type { Ending } from '../content/endings'
import type { PlayerSystem } from './player'
import type { Game, Zone } from './runtime'

type F = Facts<GameFacts>
const fresh = () => new Facts(registry)
const snap = (f: F) => f.snapshot() as FactValues<GameFacts>
const find = (f: F, ...cs: ClueId[]) => cs.forEach((c) => f.set(`clue.${c}`, true, 'test'))
const derive = (f: F, route: ClueId[], id: ConclusionId) => {
  find(f, ...route)
  const r = connect(f, route)
  expect(r, `${route.join('+')} → ${id}`).toMatchObject({ kind: 'new', id })
  expect(f.get(`conclusion.${id}`)).toBe(true)
}
const pick = (r: DialogueRunner, text: string) => {
  const v = r.view()!
  const i = v.choices.findIndex((c) => c.startsWith(text))
  expect(i, `choice "${text}" in ${JSON.stringify(v.choices)}`).toBeGreaterThanOrEqual(0)
  return r.choose(i)
}
const DEFS = conclusions as Record<ConclusionId, ConclusionDef>
const M2_CLUES: readonly ClueId[] = [
  'shrine_inscription', 'road_stone', 'bridge_name', 'sledge_wreck', 'inn_table', 'unfinished_marker',
  'carver_ledger', 'account_stone', 'gate_log', 'rite_leaf', 'innkeeper_waits', 'warden_account',
  'warden_confession', 'carver_keeps', 'shrine_custom', 'echo_bridge',
]
const M2_CONCLUSIONS: readonly ConclusionId[] = [
  'carter_missing', 'carter_dead', 'warden_left_him', 'warden_truth', 'carver_keeping', 'roadstone_rite', 'name_unfinished',
]
const m2Ints = Object.entries(interactables).filter(([, d]) => d.zone === 'kethven') as [string, InteractableDef][]

describe('Mission 2 content (docs/MISSION2_DESIGN.md)', () => {
  it('has the planned 16 clues and every one has a source', () => {
    expect(M2_CLUES).toHaveLength(16)
    for (const c of M2_CLUES) expect(c in clues, c).toBe(true)
    // 10 interactables, 5 dialogue clues, 1 Echo.
    expect(m2Ints).toHaveLength(10)
    expect(m2Ints.every(([, d]) => d.clue !== undefined)).toBe(true)
    const intClues = m2Ints.map(([, d]) => d.clue!)
    expect(new Set(intClues).size).toBe(10)
    const sources = new Set<ClueId>(intClues)
    const dialogueClues = new Set<ClueId>()
    for (const [id, npc] of Object.entries(npcs) as [NpcId, NpcDef][]) {
      if (npc.zone !== 'kethven') continue
      for (const n of Object.values(npc.nodes) as DialogueNode[]) {
        for (const e of n.then ?? []) if ('clue' in e) dialogueClues.add(e.clue)
      }
      expect(id).toBeTruthy()
    }
    expect(dialogueClues.size).toBe(5)
    for (const c of dialogueClues) sources.add(c)
    const echoes = Object.values(echoSites).filter((s) => s.zone === 'kethven')
    expect(echoes.map((s) => s.clue)).toEqual(['echo_bridge'])
    sources.add(echoes[0]!.clue)
    for (const c of M2_CLUES) expect(sources.has(c), `${c} has no source`).toBe(true)
  })

  it('every Kethven interactable has its INT_ anchor in the exported GLB', () => {
    const b = readFileSync('public/assets/zones/kethven.glb')
    const nodes = nodesFromGltf(glbJson(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer))
    const ints = new Set(nodes.filter((n) => n.name.startsWith('INT_')).map((n) => n.name.slice(4)))
    for (const [id] of m2Ints) expect(ints.has(id), `INT_${id}`).toBe(true)
  })

  it('has 7 conclusions with ≥2 valid routes each and 6 journal questions', () => {
    for (const id of M2_CONCLUSIONS) {
      expect(id in conclusions, id).toBe(true)
      expect(DEFS[id].routes.length, id).toBeGreaterThanOrEqual(2)
    }
    expect(mainQuest2.parts).toHaveLength(6)
    for (const p of mainQuest2.parts) expect(p.answeredBy in conclusions, p.answeredBy).toBe(true)
    const f = fresh()
    const before = journalSections(f).length
    f.set('m2.arrived', true, 'test')
    expect(journalSections(f).length).toBe(before + 1)
    const questions = journalQuestions(f).filter((q) => mainQuest2.parts.some((p) => p.question === q.question))
    expect(questions).toHaveLength(4) // who, how, carver, rite
    f.set('conclusion.carter_dead', true, 'test')
    f.set('conclusion.carver_keeping', true, 'test')
    expect(journalQuestions(f).filter((q) => mainQuest2.parts.some((p) => p.question === q.question))).toHaveLength(6)
  })

  it('every M2 conclusion route can be connected from a fresh journal; warden_left_him overturns', () => {
    for (const id of M2_CONCLUSIONS) {
      for (const route of DEFS[id].routes) {
        const f = fresh()
        derive(f, [...route], id)
      }
    }
    const f = fresh()
    derive(f, ['warden_account', 'gate_log'], 'warden_left_him')
    expect(isOverturned(f, 'warden_left_him')).toBe(false)
    derive(f, ['warden_confession', 'bridge_name'], 'warden_truth')
    expect(isOverturned(f, 'warden_left_him')).toBe(true)
  })
})

describe('Mission 2 dialogue', () => {
  it('innkeeper: kept place clue, then hears the truth once the death is known', () => {
    const f = fresh()
    const r = new DialogueRunner(f)
    r.start('innkeeper')
    expect(r.view()!.choices.some((c) => c.startsWith('I know what happened'))).toBe(false)
    pick(r, 'Who is the second place for?')
    expect(f.get('clue.innkeeper_waits')).toBe(true)
    pick(r, 'What was he carrying?')
    pick(r, 'Something else')
    pick(r, 'Has anyone gone missing?')
    pick(r, 'Goodbye.')
    expect(r.view()).toBeNull()
    f.set('conclusion.carter_dead', true, 'test')
    r.start('innkeeper')
    pick(r, 'I know what happened')
    expect(f.get('m2.told.innkeeper')).toBe(true)
    expect(f.get('trust.innkeeper')).toBe(1)
    const after = r.start('innkeeper')
    expect(after!.lines[0]!.text).toMatch(/only the wind/)
  })

  it('warden: account first, then presenting evidence gets the confession', () => {
    const f = fresh()
    const r = new DialogueRunner(f)
    r.start('warden')
    expect(r.view()!.choices).not.toContain('[Present evidence]')
    pick(r, 'What happened on the bridge?')
    expect(f.get('clue.warden_account')).toBe(true)
    pick(r, 'Something else')
    find(f, 'inn_table')
    pick(r, '[Present evidence]')
    expect(r.present('inn_table')!.lines[0]!.text).toMatch(/proves nothing/) // wrong evidence
    expect(f.get('clue.warden_confession')).toBe(false)
    pick(r, 'Something else')
    find(f, 'gate_log')
    pick(r, '[Present evidence]')
    expect(r.view()!.present!.map((c) => c.id)).toContain('gate_log')
    r.present('gate_log')
    expect(f.get('clue.warden_confession')).toBe(true)
    expect(f.get('trust.warden')).toBe(1)
    const next = r.start('warden')
    pick(r, 'Why did you hide it?')
    expect(next!.lines[0]!.text).toMatch(/sleeping better/)
  })

  it('carver: keeps the clue, admits why when shown his work, then supports release', () => {
    const f = fresh()
    const r = new DialogueRunner(f)
    r.start('carver')
    pick(r, 'What are you carving?')
    expect(f.get('clue.carver_keeps')).toBe(true)
    pick(r, 'Something else')
    find(f, 'account_stone', 'unfinished_marker')
    pick(r, '[Present evidence]')
    r.present('account_stone')
    expect(f.get('npc.carver_admitted')).toBe(true)
    expect(r.view()!.choices.some((c) => c.startsWith('He could be named'))).toBe(false)
    r.start('carver')
    expect(r.view()!.lines[0]!.text).toMatch(/I have said it/)
    f.set('conclusion.name_unfinished', true, 'test')
    r.start('carver')
    pick(r, 'He could be named once')
    expect(f.get('npc.carver_support')).toBe(true)
    const after = r.start('carver')
    expect(after!.lines[0]!.text).toMatch(/too tired to hold it/)
  })

  it('shrine-keeper: says the rite order, then supports once the rite is understood', () => {
    const f = fresh()
    const r = new DialogueRunner(f)
    r.start('shrine_keeper')
    expect(r.view()!.choices.some((c) => c.startsWith('Will you lead'))).toBe(false)
    pick(r, 'What is the road-stone rite?')
    expect(f.get('clue.shrine_custom')).toBe(true)
    expect(f.get('trust.shrine_keeper')).toBe(1)
    pick(r, 'Something else')
    f.set('conclusion.roadstone_rite', true, 'test')
    r.start('shrine_keeper')
    pick(r, 'Will you lead the rite')
    expect(f.get('npc.shrine_keeper_support')).toBe(true)
    const after = r.start('shrine_keeper')
    expect(after!.lines[0]!.text).toMatch(/Turn the stones to the rite/)
  })
})

describe('Mission 2 puzzle and endings', () => {
  it('rite stones take Cut → Carry → Name → Let go only, setting m2.puzzle_rite', () => {
    expect(RITE_STEPS).toEqual(RITE_SOLUTION)
    expect(riteSolved([...RITE_SOLUTION])).toBe(true)
    expect(riteSolved(['carry', 'cut', 'name', 'let_go'])).toBe(false)
    expect(riteSolved(['cut', 'carry', 'name', null])).toBe(false)
    expect(riteSolved([...RITE_SOLUTION].reverse())).toBe(false)
    const f = fresh()
    expect(solveRite(f, ['cut', 'carry', 'name', null])).toBe(false)
    expect(f.get('m2.puzzle_rite')).toBe(false)
    expect(solveRite(f, [...RITE_SOLUTION])).toBe(true)
    expect(f.get('m2.puzzle_rite')).toBe(true)
  })

  it('Release is reachable from clues, dialogue support and the rite puzzle (not before)', () => {
    const f = fresh()
    expect(f.evaluate(m2Endings.release)).toBe(false)
    derive(f, ['sledge_wreck', 'bridge_name'], 'carter_dead')
    derive(f, ['shrine_inscription', 'rite_leaf'], 'roadstone_rite')
    expect(f.evaluate(m2Endings.release)).toBe(false) // no puzzle, no support
    solveRite(f, [...RITE_SOLUTION])
    expect(f.evaluate(m2Endings.release)).toBe(false) // still no support
    f.set('npc.shrine_keeper_support', true, 'test')
    expect(f.evaluate(m2Endings.release)).toBe(true)
  })

  it('Release route: shrine-keeper support + rite puzzle opens the ending', () => {
    const f = fresh()
    derive(f, ['sledge_wreck', 'bridge_name'], 'carter_dead')
    derive(f, ['shrine_inscription', 'rite_leaf'], 'roadstone_rite')
    solveRite(f, [...RITE_SOLUTION])
    const r = new DialogueRunner(f)
    r.start('shrine_keeper')
    pick(r, 'What is the road-stone rite?')
    pick(r, 'Something else')
    pick(r, 'Will you lead the rite')
    expect(f.get('npc.shrine_keeper_support')).toBe(true)
    expect(f.evaluate(m2Endings.release)).toBe(true)
    expect(f.evaluate(m2Endings.keep)).toBe(false)
    expect(f.evaluate(m2Endings.erase)).toBe(false)
  })

  it('Release also works through the carver support route', () => {
    const f = fresh()
    derive(f, ['sledge_wreck', 'bridge_name'], 'carter_dead')
    derive(f, ['shrine_inscription', 'rite_leaf'], 'roadstone_rite')
    derive(f, ['road_stone', 'unfinished_marker'], 'name_unfinished')
    solveRite(f, [...RITE_SOLUTION])
    const r = new DialogueRunner(f)
    r.start('carver')
    pick(r, 'What are you carving?')
    pick(r, 'Something else')
    find(f, 'account_stone')
    pick(r, '[Present evidence]')
    r.present('account_stone')
    r.start('carver')
    pick(r, 'He could be named once')
    expect(f.get('npc.carver_support')).toBe(true)
    expect(f.evaluate(m2Endings.release)).toBe(true)
  })

  it('Keep is reachable: carver_keeping + name_unfinished + the carver admitted it', () => {
    const f = fresh()
    expect(f.evaluate(m2Endings.keep)).toBe(false)
    derive(f, ['carver_ledger', 'account_stone'], 'carver_keeping')
    derive(f, ['road_stone', 'unfinished_marker'], 'name_unfinished')
    expect(f.evaluate(m2Endings.keep)).toBe(false) // not admitted yet
    const r = new DialogueRunner(f)
    r.start('carver')
    pick(r, 'What are you carving?')
    pick(r, 'Something else')
    pick(r, '[Present evidence]')
    r.present('unfinished_marker')
    expect(f.get('npc.carver_admitted')).toBe(true)
    expect(f.evaluate(m2Endings.keep)).toBe(true)
  })

  it('Erase is reachable: carver_keeping + carter_dead', () => {
    const f = fresh()
    expect(f.evaluate(m2Endings.erase)).toBe(false)
    derive(f, ['carver_ledger', 'account_stone'], 'carver_keeping')
    derive(f, ['sledge_wreck', 'bridge_name'], 'carter_dead')
    expect(f.evaluate(m2Endings.erase)).toBe(true)
  })

  it('ending use anchors open only while their ending is available and m2.ending is unset', () => {
    const byUse = (use: NonNullable<InteractableDef['use']>) => m2Ints.find(([, d]) => d.use === use)!
    const rite = byUse('rite_stones')
    expect(rite[0]).toBe('shrine_inscription')
    const f = fresh()
    expect(f.evaluate(rite[1].useWhen!)).toBe(true)
    solveRite(f, [...RITE_SOLUTION])
    expect(f.evaluate(rite[1].useWhen!)).toBe(false)

    const release = byUse('release')
    const keep = byUse('keep')
    const erase = byUse('erase')
    expect(release[0]).toBe('road_stone')
    expect(keep[0]).toBe('account_stone')
    expect(erase[0]).toBe('bridge_name')
    const g = fresh()
    expect(g.evaluate(release[1].useWhen!)).toBe(false)
    expect(g.evaluate(keep[1].useWhen!)).toBe(false)
    expect(g.evaluate(erase[1].useWhen!)).toBe(false)
    derive(g, ['sledge_wreck', 'bridge_name'], 'carter_dead')
    derive(g, ['shrine_inscription', 'rite_leaf'], 'roadstone_rite')
    solveRite(g, [...RITE_SOLUTION])
    g.set('npc.shrine_keeper_support', true, 'test')
    expect(g.evaluate(release[1].useWhen!)).toBe(true)
    g.set('m2.ending', 'release', 'test')
    expect(g.evaluate(release[1].useWhen!)).toBe(false)
    const h = fresh()
    derive(h, ['carver_ledger', 'account_stone'], 'carver_keeping')
    derive(h, ['road_stone', 'unfinished_marker'], 'name_unfinished')
    h.set('npc.carver_admitted', true, 'test')
    expect(h.evaluate(keep[1].useWhen!)).toBe(true)
    h.set('m2.ending', 'keep', 'test')
    expect(h.evaluate(keep[1].useWhen!)).toBe(false)
    const k = fresh()
    derive(k, ['carver_ledger', 'account_stone'], 'carver_keeping')
    derive(k, ['sledge_wreck', 'bridge_name'], 'carter_dead')
    expect(k.evaluate(erase[1].useWhen!)).toBe(true)
    k.set('m2.ending', 'erase', 'test')
    expect(k.evaluate(erase[1].useWhen!)).toBe(false)
  })

  it('every M2 ending epilogue carries Morhal’s state and varies with clues, support and trust', () => {
    for (const e of ['break', 'contain', 'funeral', 'leave', ''] as const) {
      expect(kethvenArrival(e)).toMatch(/Kethven/)
    }
    expect(new Set(['break', 'contain', 'funeral', 'leave', ''].map(kethvenArrival)).size).toBe(5)
    expect(new Set(['break', 'contain', 'funeral', 'leave', ''].map(morhalState)).size).toBe(5)

    for (const ending of ['release', 'keep', 'erase'] as Ending2[]) {
      for (const m1 of ['break', 'contain', 'funeral', 'leave', ''] as const) {
        const f = fresh()
        f.set('ending', m1, 'test')
        const ep = epilogue2(ending, snap(f))
        expect(ep.paragraphs.length).toBeGreaterThan(1)
        expect(ep.paragraphs[ep.paragraphs.length - 1]).toBe(morhalState(m1))
      }
    }
    const plain = fresh()
    plain.set('ending', 'break', 'test')
    const toldF = fresh()
    toldF.set('ending', 'break', 'test')
    toldF.set('m2.told.innkeeper', true, 'test')
    toldF.set('npc.shrine_keeper_support', true, 'test')
    toldF.set('clue.echo_bridge', true, 'test')
    const epPlain = epilogue2('release', snap(plain))
    const epFull = epilogue2('release', snap(toldF))
    expect(epPlain.title).toBe('The name let go')
    expect(epFull.paragraphs.join(' ')).toMatch(/sets out one cup/)
    expect(epFull.paragraphs.join(' ')).toMatch(/shrine-keeper leads/)
    expect(epFull.paragraphs.join(' ')).toMatch(/bridge’s echo/)
    expect(epPlain.paragraphs.join(' ')).not.toMatch(/sets out one cup/)
    expect(epFull.paragraphs.join(' ')).not.toBe(epPlain.paragraphs.join(' '))
  })

  it('K skip panel and finish follow the zone: Morhal ends Mission 1, Kethven ends Mission 2', () => {
    const zone = (id: string) =>
      ({ id, root: new Group(), disposer: { trackObject() {}, track() {} } }) as unknown as Zone
    const game = {
      input: { consumePress: () => false },
      hud: { getSnapshot: () => ({ mode: 'explore' }) },
      setPuzzle() {},
      openPanel() {},
      closePanel() {},
      notify() {},
    } as unknown as Game
    const player = { frozen: false } as unknown as PlayerSystem
    const ends1: Ending[] = []
    const ends2: Ending2[] = []
    const f = fresh()
    const sys = new PuzzleSystem(game, f, player, (e) => ends1.push(e), undefined, (e) => ends2.push(e))
    sys.enterZone(zone('village'))
    expect(sys.finishMission()).toBe(1)
    expect(sys.finish('leave')).toBe(true)
    expect(sys.finish('leave')).toBe(false)
    expect(ends1).toEqual(['leave'])
    expect(f.get('m2.ending')).toBe('')

    // Travelling north after a Mission 1 ending: K must now finish Mission 2, even though
    // `ending` is already set; it never overwrites Mission 1's ending.
    sys.enterZone(zone('kethven'))
    expect(sys.finishMission()).toBe(2)
    expect(sys.finish('funeral')).toBe(false) // Mission 1 ending is already set
    expect(sys.finish2('keep')).toBe(true)
    expect(f.get('m2.ending')).toBe('keep')
    expect(f.get('ending')).toBe('leave')
    expect(sys.finish2('erase')).toBe(false)
    expect(ends2).toEqual(['keep'])
    expect(sys.finishMission()).toBe(2)
  })
})
