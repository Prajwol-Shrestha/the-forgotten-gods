import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { formatIssue, glbJson, nodesFromGltf, validateLevel } from '../engine/level'
import { facts } from './facts'
import { zones } from './zones'

/** CI gate: every zone GLB must validate with no errors (architecture §4.4). */
const content = (interactables: readonly string[]) => ({ interactables, facts: Object.keys(facts), zones: Object.keys(zones) })
const read = (path: string) => {
  const b = readFileSync(path)
  return nodesFromGltf(glbJson(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer))
}

describe('zone levels', () => {
  for (const [id, def] of Object.entries(zones)) {
    it(`${id} validates without errors`, () => {
      const { issues, hooks } = validateLevel(id, read(`public/${def.file}`), content(def.interactables))
      const errors = issues.filter((i) => i.severity === 'error').map(formatIssue)
      expect(errors).toEqual([])
      expect(hooks.length).toBeGreaterThan(0)
    })
  }

  it('every door leads to a spawn that exists in its target zone', () => {
    const spawnsOf = (id: string) =>
      read(`public/${zones[id as keyof typeof zones].file}`).filter((n) => n.name.startsWith('SPAWN_')).map((n) => n.name.slice(6))
    const doors: string[] = []
    for (const [id, def] of Object.entries(zones)) {
      for (const n of read(`public/${def.file}`)) {
        const { zone, spawn = 'default' } = n.extras as { zone?: string; spawn?: string }
        if (!n.name.startsWith('TRIG_') || zone === undefined) continue
        doors.push(`${id}:${n.name}`)
        expect(spawnsOf(zone), `${id} ${n.name} -> ${zone}`).toContain(spawn)
      }
    }
    expect(doors).toEqual(expect.arrayContaining(['village:TRIG_sanctuary', 'sanctuary:TRIG_exit', 'kethven:TRIG_road']))
  })

  it('every zone file is catalogued', () => {
    const files = readdirSync('public/assets/zones').filter((f) => f.endsWith('.glb'))
    expect(files.sort()).toEqual(Object.values(zones).map((z) => z.file.split('/').pop()).sort())
  })

  it('reports the deliberately broken Blender export correctly', () => {
    const { issues } = validateLevel('broken', read('src/engine/__fixtures__/broken_zone.glb'), content([]))
    const lines = issues.map(formatIssue)
    const expected = [
      /COL_ground \(metadata\) expected surface/,
      /broken \(required-anchor\) expected SPAWN_default, found SPAWN_gate/,
      /INTR_portrait \(near-miss-prefix\).*did you mean INT_\?/,
      /INT_Portrait \(name-grammar\).*INT_portrait/,
      /TRIG_door \(metadata\) expected a box mesh/,
      /TRIG_door \(required-anchor\).*did you mean gate\?/,
      /CAM_hall \(metadata\) expected camera volume with profile/,
      /INT_bowl\.001 \(unique-id\)/,
    ]
    for (const re of expected) expect(lines.some((l) => re.test(l)), `${re}\n${lines.join('\n')}`).toBe(true)
  })
})
