import type { FactRegistry } from '../game/facts'

/**
 * The fact registry. Slice content (clues, trust, endings…) lands here in
 * Stage 5; for now only test-course facts exist.
 */
export const facts = {
  'world.test_course.entered_room': { type: 'boolean', default: false },
} as const satisfies FactRegistry

export type GameFacts = typeof facts
