import type { FactRegistry } from '../game/facts'
import { clues, conclusions, NAME_MARKERS } from './investigation'
import { MARKS } from './resonance'

type Flag = { readonly type: 'boolean'; readonly default: false }
const flags = <P extends string, K extends string>(prefix: P, ids: readonly K[]) =>
  Object.fromEntries(ids.map((id) => [`${prefix}.${id}`, { type: 'boolean', default: false }])) as { [I in K as `${P}.${I}`]: Flag }

/**
 * The fact registry. Investigation facts are generated from its content:
 * clue.<id> (found), conclusion.<id> (reached), name.<marker> (name recovered).
 */
export const facts = {
  'world.test_course.entered_room': { type: 'boolean', default: false },
  ...flags('clue', Object.keys(clues) as (keyof typeof clues)[]),
  ...flags('conclusion', Object.keys(conclusions) as (keyof typeof conclusions)[]),
  ...flags('name', NAME_MARKERS),
  ...flags('mark', MARKS),
  /** Failed board connections (hint ladder). */
  'board.failed': { type: 'number', default: 0, min: 0 },
  // NPCs (dialogue.ts): trust -3..3, support for ending C, share-or-withhold.
  'trust.custodian': { type: 'number', default: 0, min: -3, max: 3 },
  'trust.widow': { type: 'number', default: 0, min: -3, max: 3 },
  'trust.elder': { type: 'number', default: 0, min: -3, max: 3 },
  'trust.hunter': { type: 'number', default: 0, min: -3, max: 3 },
  'trust.child': { type: 'number', default: 0, min: -3, max: 3 },
  'trust.innkeeper': { type: 'number', default: 0, min: -3, max: 3 },
  'trust.carver': { type: 'number', default: 0, min: -3, max: 3 },
  'trust.warden': { type: 'number', default: 0, min: -3, max: 3 },
  'trust.shrine_keeper': { type: 'number', default: 0, min: -3, max: 3 },
  'npc.custodian_accused': { type: 'boolean', default: false },
  'npc.custodian_support': { type: 'boolean', default: false },
  'npc.elder_support': { type: 'boolean', default: false },
  'npc.hunter_path_shown': { type: 'boolean', default: false },
  // Mission 2 (dialogue.ts): support for Release, and the carver's admission for Keep.
  'npc.carver_support': { type: 'boolean', default: false },
  'npc.carver_admitted': { type: 'boolean', default: false },
  'npc.shrine_keeper_support': { type: 'boolean', default: false },
  'told.widow': { type: 'boolean', default: false },
  'told.elder': { type: 'boolean', default: false },
  // Resonance and puzzles (Stage 7).
  'echo.granted': { type: 'boolean', default: false },
  'puzzle.marks_open': { type: 'boolean', default: false },
  'puzzle.sluice_drained': { type: 'boolean', default: false },
  'combat.nest_cleared': { type: 'boolean', default: false },
  // Ending carried out (Stage 8); '' while the mission is open.
  ending: { type: 'string', default: '', options: ['', 'break', 'contain', 'funeral', 'leave'] },
  // Mission 2 (docs/MISSION2_DESIGN.md): arrived in Kethven.
  'm2.arrived': { type: 'boolean', default: false },
  'm2.puzzle_rite': { type: 'boolean', default: false },
  'm2.told.innkeeper': { type: 'boolean', default: false },
  // Mission 2 ending carried out (separate from Mission 1's `ending`); '' while open.
  'm2.ending': { type: 'string', default: '', options: ['', 'release', 'keep', 'erase'] },
} as const satisfies FactRegistry

export type GameFacts = typeof facts
