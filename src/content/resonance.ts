import type { Condition } from '../game/facts'
import type { GameFacts } from './facts'
import type { ClueId } from './investigation'

/**
 * Echo sites, household marks and sanctuary puzzles (systems §13–14). PLACEHOLDER:
 * positions follow the greybox layouts; mark shapes and the procession order are
 * stand-ins, not canon. Echo shows a fragment, never a full replay (L-54).
 */
export interface EchoSite {
  zone: string
  /** Centre (x, y, z) and radius in which holding Q shows the tableau. */
  at: [number, number, number]
  radius: number
  clue: ClueId
  /** Frozen translucent figures: x, z offsets from the centre and facing. */
  figures: [dx: number, dz: number, facing: number][]
}

export const echoSites: Record<string, EchoSite> = {
  shore: {
    zone: 'village',
    at: [40.5, -0.5, -34],
    radius: 7.5,
    clue: 'echo_procession',
    // Six walkers in a line toward the mound, the leaders already on the broken ice.
    figures: [[1.6, -1.6, 2.4], [0.8, -0.6, 2.4], [0, 0.4, 2.4], [-0.8, 1.4, 2.4], [-1.6, 2.4, 2.4], [-2.4, 3.4, 2.4]],
  },
  pool: {
    zone: 'sanctuary',
    at: [0, -5.5, -86],
    radius: 4,
    clue: 'echo_pool',
    figures: [[0, -2, Math.PI], [1.2, -1.4, Math.PI * 0.8]],
  },
  // Mission 2: the bridge at Kethven. The carter shoves the warden toward the south
  // bank as the parapet gives way; the warden stumbles clear, the carter does not.
  bridge: {
    zone: 'kethven',
    at: [0, 0.15, -34.8],
    radius: 6.5,
    clue: 'echo_bridge',
    figures: [
      [0.7, 2.6, Math.PI], // the warden, shoved toward the south bank
      [-1.2, 0.2, -2.45], // the carter, braced at the broken west parapet
      [0.2, 3.6, Math.PI], // the warden's footing giving way
    ],
  },
}

/** Strain (render-only, systems §13). Rises per Echo, decays slowly; locks Echo at 100 until below 50. */
export const strainTuning = { perUse: 32, pullUse: 18, decayPerSecond: 2.2, holdSeconds: 1, lockUntil: 50 }

/** Household marks of the drowned (puzzle 1). Found by inspecting the listed interactables. */
export const MARKS = ['ring', 'two_lines', 'hook', 'cross', 'wave', 'triangle'] as const
export type Mark = (typeof MARKS)[number]
export const markLabels: Record<Mark, string> = { ring: '◯ ring', two_lines: '‖ two lines', hook: 'ʃ hook', cross: '✕ cross', wave: '∿ wave', triangle: '△ triangle' }
/** Keyed by the clue whose discovery shows the mark(s). */
export const markSources: Partial<Record<ClueId, Mark[]>> = {
  forgotten_home: ['ring', 'hook', 'wave'], // a whole family drowned
  portrait: ['two_lines'],
  blank_marker: ['cross'],
  lineage_gaps: ['triangle'],
}
/** Procession order, seen in the shore Echo. */
export const PROCESSION: readonly Mark[] = ['hook', 'ring', 'cross', 'wave', 'two_lines', 'triangle']

/** Sluice (puzzle 2): three gates; this setting drains the flooded foot of the ramp. Hint in the sluice inspect text. */
export const SLUICE_GATES = ['lake', 'well', 'pool'] as const
export const SLUICE_SOLUTION: Record<(typeof SLUICE_GATES)[number], boolean> = { lake: false, well: true, pool: true }

/** Sanctuary barriers (greybox): solid until their condition holds; walking in sends you back. */
export const barriers: { id: string; zone: string; min: [number, number, number]; max: [number, number, number]; open: Condition<GameFacts>; blocked: string; back: [x: number, y: number, z: number, facing: number]; look: 'door' | 'water' }[] = [
  { id: 'marks_door', zone: 'sanctuary', min: [-1.5, -2.5, -41], max: [1.5, 1.5, -40], open: { fact: 'puzzle.marks_open', op: '==', value: true }, blocked: 'The inner door is shut. Six stones above it wait for household marks.', back: [0, -2.45, -38.6, Math.PI], look: 'door' },
  { id: 'flooded_ramp', zone: 'sanctuary', min: [-1.5, -6, -58.5], max: [1.5, -3, -56.5], open: { fact: 'puzzle.sluice_drained', op: '==', value: true }, blocked: 'Deep, freezing water floods the foot of the ramp. The sluice might drain it.', back: [0, -4.3, -54.2, Math.PI], look: 'water' },
]
