import type { FactValues } from '../game/facts'
import type { GameFacts } from './facts'
import { NAME_MARKERS } from './investigation'

/**
 * Epilogues (GDD §17.4). PLACEHOLDER WRITING restating the approved results; the
 * share-or-withhold variations (who led, what the widow was told) are [PROPOSAL].
 */
export type Ending = 'break' | 'contain' | 'funeral' | 'leave'
type V = FactValues<GameFacts>

/** Walking out on the road (always available, with a confirmation). */
export const roadExit = { zone: 'village', min: [-46, -5, 40] as const, max: [-40, 12, 46] as const, back: [-38, 0.2, 38, -Math.PI / 4] as const }

export function epilogue(ending: Ending, f: V): { title: string; paragraphs: string[] } {
  const names = NAME_MARKERS.filter((m) => f[`name.${m}`]).length
  const widow = f['told.widow'] ? 'The widow keeps setting two cups. One morning she remembers why.' : null
  switch (ending) {
    case 'break':
      return {
        title: 'The seal is broken',
        paragraphs: [
          'Every memory returns at once. Morhal wakes to all its grief together, raw and unsheltered.',
          'In the days after, the village holds the funerals that never happened.',
          ...(widow ? [widow] : []),
        ],
      }
    case 'contain':
      return {
        title: 'The water is closed',
        paragraphs: [
          'The gates hold. The forgetting stops spreading, and the living keep each other.',
          'The drowned stay forgotten. The sanctuary stays sealed.',
        ],
      }
    case 'funeral': {
      const leader = f['npc.custodian_support'] ? 'The custodian' : 'The elder'
      return {
        title: 'The unfinished funeral',
        paragraphs: [
          `${leader} leads the village to the stones. One by one, the names you found are carved and spoken.`,
          names >= 6
            ? 'Every one of the drowned is remembered, gradually, one spoken name at a time.'
            : `${names} of the drowned are remembered. Beside them the village raises a blank stone, "for those we could not name".`,
          'Grief arrives, but with a rite to hold it.',
          ...(widow ? [widow] : []),
        ],
      }
    }
    case 'leave':
      return {
        title: 'The road',
        paragraphs: ['You walk out of Morhal on the road you came in by.', 'Behind you the forgetting goes on, unresolved.'],
      }
  }
}
