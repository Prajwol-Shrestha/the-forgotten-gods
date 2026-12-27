import { describe, expect, it } from 'vitest'
import type { FactRegistry } from './facts'
import saveV1Legacy from './__fixtures__/save-v1-legacy-trust.json?raw'
import saveV1 from './__fixtures__/save-v1.json?raw'
import { checksum, createSave, loadSave, SaveSlots, serialiseSave, type SaveSchema } from './save'

const registry = {
  'clue.a': { type: 'boolean', default: false },
  'trust.elder': { type: 'number', default: 0, min: -3, max: 3 },
  'world.village.door_open': { type: 'boolean', default: false },
} as const satisfies FactRegistry

const schema: SaveSchema = { version: 1, oldestSupported: 1, migrations: {}, renames: {}, registry }
const data = {
  player: { position: [1, 0, 2] as [number, number, number], facing: 0.5, health: 1, stamina: 0.8 },
  facts: { 'clue.a': true, 'trust.elder': 2, 'world.village.door_open': false },
}


describe('save envelope', () => {
  it('round-trips save → load → save with identical data', () => {
    const e = createSave(schema, 'village', data, 'test', new Date('2026-12-26T00:00:00Z'))
    const r = loadSave(serialiseSave(e), schema)
    expect(r.ok && r.envelope.data).toEqual(data)
    expect(r.ok && serialiseSave(r.envelope)).toBe(serialiseSave(e))
  })

  it('checksum ignores key order', () => {
    expect(checksum({ a: 1, b: [1, { c: 2, d: 3 }] })).toBe(checksum({ b: [1, { d: 3, c: 2 }], a: 1 }))
  })

  it('reports damage: bad JSON, wrong format, tampered data', () => {
    expect(loadSave('{oops', schema)).toMatchObject({ ok: false, reason: 'damaged' })
    expect(loadSave('{"format":"other"}', schema)).toMatchObject({ ok: false, reason: 'damaged' })
    const e = createSave(schema, 'village', data, 'test')
    const tampered = serialiseSave(e).replace('"trust.elder":2', '"trust.elder":3')
    expect(loadSave(tampered, schema)).toMatchObject({ ok: false, reason: 'damaged', message: expect.stringMatching(/checksum/) })
  })

  it('refuses a newer save without changing it', () => {
    const e = createSave({ version: 5 }, 'village', data, 'future')
    expect(loadSave(serialiseSave(e), schema)).toMatchObject({ ok: false, reason: 'newer' })
  })

  it('refuses too-old saves unless best effort', () => {
    const s2 = { ...schema, version: 3, oldestSupported: 2 }
    const old = serialiseSave(createSave({ version: 1 }, 'village', data, 'old'))
    expect(loadSave(old, s2)).toMatchObject({ ok: false, reason: 'too-old' })
    const be = loadSave(old, s2, { bestEffort: true })
    expect(be.ok && be.warnings[0]).toMatch(/best-effort/)
  })

  it('migrates step by step, applies renames, validates facts', () => {
    // Pretend schema v2 renamed clue.a → clue.alpha and v1 stored trust as a string.
    const v2: SaveSchema = {
      version: 2,
      oldestSupported: 1,
      migrations: {
        1: (d) => {
          const facts = { ...(d.facts as Record<string, unknown>) }
          if (typeof facts['trust.elder'] === 'string') facts['trust.elder'] = Number(facts['trust.elder'])
          return { ...d, facts }
        },
      },
      renames: { 'clue.a': 'clue.alpha' },
      registry: { ...registry, 'clue.a': undefined as never, 'clue.alpha': { type: 'boolean', default: false } },
    }
    delete (v2.registry as Record<string, unknown>)['clue.a']
    const r = loadSave(saveV1Legacy, v2)
    if (!r.ok) throw new Error(r.message)
    expect(r.envelope.schemaVersion).toBe(2)
    expect(r.envelope.data.facts).toEqual({ 'clue.alpha': true, 'trust.elder': 2, 'world.village.door_open': false })
    expect(r.warnings).toEqual(['dropped unknown fact "clue.removed"'])
  })

  it('loads the stored v1 fixture (current schema)', () => {
    const r = loadSave(saveV1, schema)
    if (!r.ok) throw new Error(r.message)
    expect(r.envelope.zoneId).toBe('village')
    expect(r.envelope.data.facts['trust.elder']).toBe(2)
    expect(r.warnings).toEqual([])
  })

  it('falls back to the spawn when the stored position is invalid', () => {
    const bad = createSave(schema, 'village', { ...data, player: { ...data.player, position: [1, Number.NaN, 2] as never } }, 't')
    // NaN serialises as null inside the array, which fails validation.
    const r = loadSave(serialiseSave(bad), schema)
    expect(r.ok && r.envelope.data.player.position).toBeNull()
  })
})

describe('SaveSlots', () => {
  const memory = () => {
    const m = new Map<string, string>()
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m }
  }

  it('keeps the previous save as a backup and falls back to it when damaged', () => {
    const s = memory()
    const slots = new SaveSlots(s, schema)
    slots.write('auto', createSave(schema, 'village', data, 'b1'))
    slots.write('auto', createSave(schema, 'sanctuary', data, 'b2'))
    s.m.set('aethra.save.auto', 'garbage')
    const r = slots.read('auto')
    expect(r.ok && r.envelope.zoneId).toBe('village')
    expect(r.fromBackup).toBe(true)
  })

  it('a failed write leaves the slot unchanged', () => {
    const s = memory()
    const slots = new SaveSlots(s, schema)
    slots.write('manual1', createSave(schema, 'village', data, 'b1'))
    const quotaStorage = { ...s, setItem: (k: string, v: string) => { if (k === 'aethra.save.manual1') throw new Error('QuotaExceeded'); s.setItem(k, v) } }
    expect(() => new SaveSlots(quotaStorage, schema).write('manual1', createSave(schema, 'sanctuary', data, 'b2'))).toThrow()
    const r = slots.read('manual1')
    expect(r.ok && r.envelope.zoneId).toBe('village')
  })

  it('export → import round-trips; bad text is refused and the slot untouched', () => {
    const s = memory()
    const slots = new SaveSlots(s, schema)
    slots.write('manual1', createSave(schema, 'sanctuary', data, 'b1'))
    expect(slots.import('manual2', slots.export('manual1')!)).toBeNull()
    expect(slots.info('manual2')?.zoneId).toBe('sanctuary')
    expect(slots.import('manual3', '{"nope":1}')).toMatch(/damaged/)
    expect(slots.info('manual3')).toBeNull()
  })
})
