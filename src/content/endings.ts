import type { FactValues } from '../game/facts'
import type { GameFacts } from './facts'
import { NAME_MARKERS } from './investigation'

/**
 * Epilogues (GDD §17.4): the approved results, with the §17.4 modifiers drawn from facts:
 * whom the traveller told, the custodian's standing, the forgotten house, the lake-dwellers,
 * and optional lore found (the traveller's last journal line).
 */
export type Ending = 'break' | 'contain' | 'funeral' | 'leave'
type V = FactValues<GameFacts>

/** Walking out on the road (always available, with a confirmation). */
export const roadExit = { zone: 'village', min: [-46, -5, 40] as const, max: [-40, 12, 46] as const, back: [-38, 0.2, 38, -Math.PI / 4] as const }

/**
 * Mission 2 travel handoff: while Mission 1 is unresolved the road offers the "leave"
 * confirmation; once it has any ending, the road leads on to Kethven instead.
 */
export function roadExitDestination(ending: string): 'leave' | 'kethven' {
  return ending === '' ? 'leave' : 'kethven'
}

export function epilogue(ending: Ending, f: V): { title: string; paragraphs: string[] } {
  const names = NAME_MARKERS.filter((m) => f[`name.${m}`]).length
  const widow = f['told.widow'] ? 'The widow still sets out two cups each morning. One morning, she says his name aloud, and weeps, and does not stop setting the second cup.' : null
  const elder = f['told.elder'] ? 'The elder sits a long time with the lineage beam, a knife in his lap, waiting for the gaps to fill.' : null
  const custodian = f['npc.custodian_accused']
    ? 'The custodian, accused before the village, gives up the keys of the burial ground and leaves before the thaw. No one sees which road they take.'
    : f['npc.custodian_support']
      ? 'The custodian keeps the burial ground still. Some do not forgive them. Most remember why they did it.'
      : 'The custodian steps down from the burial ground, and sweeps the stones anyway, every morning, unasked.'
  const dwellers = f['combat.nest_cleared']
    ? 'Beneath the mound the lake-dwellers\' nest lies empty. The nets on the shore stay whole that winter.'
    : 'Pale shapes still move under the ice on still nights. The hunter keeps his lantern lit.'
  const journal = f['clue.circle_carving']
    ? 'Your last journal page holds the carving from the forest circle, its final line still unfinished: "Do not keep the whole of it…" You never learn what it meant.'
    : 'Your last journal page holds a sketch of the well, its water perfectly still.'
  switch (ending) {
    case 'break': {
      return {
        title: 'The seal is broken',
        paragraphs: [
          'The stone comes free and the pool exhales. Up in Morhal, every door opens at once. Every memory the water kept comes back in a single night, and the village wakes to a year of grief all together, raw and unsheltered.',
          'In the weeks that follow they hold the funerals that never happened. The forgotten house is opened, aired, and mourned.',
          ...[widow, elder].filter((x): x is string => !!x),
          custodian,
          dwellers,
          journal,
        ],
      }
    }
    case 'contain':
      return {
        title: 'The water is closed',
        paragraphs: [
          'The gates hold. The lake is cut from the pools, and the forgetting stops spreading. The living keep each other: no one else fades from a portrait, no other name slips from a marker.',
          'But the drowned stay forgotten. The forgotten house stays dark, and the villagers still walk past it without turning their heads. The sanctuary is sealed again, and no one in Morhal will remember why.',
          ...[widow].filter((x): x is string => !!x).map(() => 'The widow still sets out two cups each morning. She no longer wonders why.'),
          custodian,
          dwellers,
          journal,
        ],
      }
    case 'funeral': {
      const leader = f['npc.custodian_support'] ? 'The custodian' : 'The elder'
      return {
        title: 'The unfinished funeral',
        paragraphs: [
          `${leader} leads the village to the standing stones at dusk. One by one, the names you found are carved into the blank markers and spoken aloud, and with each name someone in the crowd begins to weep, and then to remember.`,
          names >= 6
            ? 'Every one of the drowned is named. Over the days that follow they come back to the village one memory at a time: a laugh, a song, a seat at a table.'
            : names === 0
              ? 'None of the drowned can be named, so the village raises one stone for all of them, left blank, "for those we could not name".'
              : `${names} of the drowned are named and remembered. Beside their stones the village raises one more, left blank, "for those we could not name".`,
          'The forgotten house is opened and its hearth relit. Grief arrives, as it always should have, but with a rite to hold it. Elyndra\'s finality is honoured, and Nymara\'s waters give back what they kept.',
          ...[widow, elder].filter((x): x is string => !!x),
          custodian,
          dwellers,
          journal,
        ],
      }
    }
    case 'leave':
      return {
        title: 'The road',
        paragraphs: [
          'You walk out of Morhal on the road you came in by. Snow fills your footprints behind you.',
          'By spring, the waystation keeper will not remember that a traveller passed this way. Behind you, the forgetting goes on, unresolved.',
          journal,
        ],
      }
  }
}
