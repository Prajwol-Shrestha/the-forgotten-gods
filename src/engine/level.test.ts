import { describe, expect, it } from 'vitest'
import { formatIssue, validateLevel, type LevelNode } from './level'

const mesh = (name: string, extras: Record<string, unknown> = {}, triangles = 12): LevelNode => ({ name, isMesh: true, triangles, hasMaterial: true, extras })
const empty = (name: string, extras: Record<string, unknown> = {}): LevelNode => ({ name, isMesh: false, triangles: 0, hasMaterial: false, extras })
const content = { interactables: ['widow_portrait'], facts: ['ending.unfinished_funeral'] }

const good: LevelNode[] = [
  mesh('COL_ground', { surface: 'snow' }),
  mesh('house_wall'), // plain visual mesh: not a hook, ignored
  empty('SPAWN_default'),
  mesh('INT_widow_portrait'),
  mesh('TRIG_lake_edge', { spawn: 'default' }),
  empty('WP_a', { links: 'b' }),
  empty('WP_b', { links: 'a' }),
  mesh('CAM_hall', { profile: 'interior' }),
  empty('CAM_portrait_view'),
  mesh('candles', { VARIANT: 'ending.unfinished_funeral', RAKE: 1 }),
]

describe('validateLevel', () => {
  it('passes a valid level and returns parsed hooks', () => {
    const { issues, hooks } = validateLevel('village', good, content)
    expect(issues).toEqual([])
    expect(hooks.map((h) => `${h.prefix}:${h.id}`)).toContain('INT:widow_portrait')
  })

  it('reports a deliberately broken level with useful messages', () => {
    const broken: LevelNode[] = [
      mesh('COL_ground'), // missing surface
      mesh('COL_rocks', { surface: 'lava' }),
      mesh('INT-portrait'), // dash, not a hook -> near miss
      mesh('int_candle'), // lowercase prefix
      mesh('INT_Portrait'), // uppercase id
      mesh('TRIGGER_lake'), // near-miss prefix
      mesh('INT_widow_portait'), // typo vs content
      mesh('INT_bowl'),
      mesh('INT_bowl.001'), // Blender duplicate
      empty('SPAWN_gate'), // no SPAWN_default
      empty('TRIG_door', { spawn: 'gat' }), // empty without size, missing spawn
      empty('WP_a', { links: 'b,c' }),
      empty('WP_b'),
      mesh('flags', { VARIANT: 'ending.unfinshed_funeral' }),
      mesh('CAM_room'),
      { ...mesh('plain', { RAKE: 1 }), hasMaterial: false },
    ]
    const { issues } = validateLevel('village', broken, content)
    const lines = issues.map(formatIssue)
    const has = (re: RegExp) => expect(lines.some((l) => re.test(l)), `expected an issue matching ${re}\n${lines.join('\n')}`).toBe(true)
    has(/COL_ground \(metadata\) expected surface = snow\|wood\|stone\|ice, found missing/)
    has(/COL_rocks \(metadata\).*found "lava"/)
    has(/INT-portrait \(name-grammar\).*INT_portrait/)
    has(/int_candle \(near-miss-prefix\).*did you mean INT_\?/)
    has(/INT_Portrait \(name-grammar\).*INT_portrait/)
    has(/TRIGGER_lake \(near-miss-prefix\).*did you mean TRIG_\?/)
    has(/INT_widow_portait \(content\).*did you mean widow_portrait\?/)
    has(/INT_bowl\.001 \(unique-id\)/)
    has(/village \(required-anchor\) expected SPAWN_default, found SPAWN_gate/)
    has(/TRIG_door \(metadata\) expected a box mesh/)
    has(/TRIG_door \(required-anchor\).*did you mean gate\?/)
    has(/WP_a \(metadata\).*WP_c missing$/)
    expect(lines.filter((l) => /INT_bowl \(content\)/.test(l))).toHaveLength(1)
    has(/CAM_room \(metadata\) expected camera volume with profile/)
    has(/flags \(metadata\).*did you mean ending\.unfinished_funeral\?/)
    has(/plain \(metadata\) expected RAKE on an object with a material/)
    has(/\[warning\] village: interactables\.widow_portrait \(content\)/)
    expect(lines.every((l) => !/WP_b/.test(l))).toBe(true)
  })

  it('warns when a collision mesh is over budget', () => {
    const { issues } = validateLevel('v', [mesh('COL_big', { surface: 'stone' }, 50000), empty('SPAWN_default')], { interactables: [], facts: [] })
    expect(issues).toMatchObject([{ severity: 'warning', rule: 'collision-budget' }])
  })

  it('checks door targets against the zone catalogue', () => {
    const nodes = [mesh('COL_g', { surface: 'stone' }), empty('SPAWN_default'), mesh('TRIG_door', { zone: 'sanctury', spawn: 'default' })]
    const { issues } = validateLevel('v', nodes, { interactables: [], facts: [], zones: ['village', 'sanctuary'] })
    expect(issues.map(formatIssue)).toEqual([expect.stringMatching(/TRIG_door \(metadata\).*"sanctury".*did you mean sanctuary\?/)])
  })
})
