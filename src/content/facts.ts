import type { FactRegistry } from '../game/facts'
import { clues, conclusions, NAME_MARKERS } from './investigation'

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
  /** Failed board connections (hint ladder). */
  'board.failed': { type: 'number', default: 0, min: 0 },
} as const satisfies FactRegistry

export type GameFacts = typeof facts
