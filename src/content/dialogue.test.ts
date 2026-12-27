import { describe, expect, it } from 'vitest'
import { npcs, type DialogueNode, type NpcDef, type NpcId } from './dialogue'
import { clues } from './investigation'

const all = Object.entries(npcs) as [NpcId, NpcDef][]

describe('dialogue content (systems §10 writing rules)', () => {
  for (const [id, npc] of all) {
    it(`${id}: beats, choices, links, reachability`, () => {
      const nodes = npc.nodes as Record<string, DialogueNode>
      for (const e of npc.entry) expect(nodes[e.node], `${id} entry ${e.node}`).toBeDefined()
      const reached = new Set(npc.entry.map((e) => e.node))
      const queue = [...reached]
      let exits = 0
      while (queue.length) {
        const n = nodes[queue.pop()!]!
        const targets = [...n.choices.map((c) => c.goto), ...Object.values(n.present?.clues ?? {}), n.present?.default]
        for (const t of targets) {
          if (t === null) exits++
          else if (t !== undefined && !reached.has(t)) {
            expect(nodes[t], `${id}: missing node ${t}`).toBeDefined()
            reached.add(t)
            queue.push(t)
          }
        }
      }
      expect(exits, `${id} has no way out`).toBeGreaterThan(0)
      for (const [nid, n] of Object.entries(nodes)) {
        expect(reached.has(nid), `${id}.${nid} unreachable`).toBe(true)
        expect(n.lines.length, `${id}.${nid} lines`).toBeLessThanOrEqual(2)
        expect(n.choices.length, `${id}.${nid} choices`).toBeLessThanOrEqual(5)
        expect(n.choices.length > 0 || n.present, `${id}.${nid} dead end`).toBeTruthy()
        for (const e of n.then ?? []) if ('clue' in e) expect(e.clue in clues).toBe(true)
        for (const c of Object.keys(n.present?.clues ?? {})) expect(c in clues).toBe(true)
      }
    })
  }
})
