import type { FactValues } from '../game/facts'
import type { GameFacts } from './facts'
import { NAME_MARKERS, type Ending2 } from './investigation'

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

/** First-arrival notice in Kethven, carrying Mission 1's ending up the north road. */
export function kethvenArrival(ending: string): string {
  switch (ending) {
    case 'break':
      return 'Kethven rises ahead, its way-shrine lamps lit against the dusk. Word has come up the road: in Morhal the doors stand open.'
    case 'contain':
      return 'Kethven rises ahead, quiet as a held breath. Down the road, Morhal has sealed its waters and kept its calm.'
    case 'funeral':
      return 'Kethven rises ahead. Word has come up the road: in Morhal the new-cut names stand at the burial ground, and the dead are mourned.'
    case 'leave':
      return 'Kethven rises ahead, half-buried in snow. Behind you the road to Morhal is already filling in.'
    default:
      return 'Kethven rises ahead, a stone-cutters’ hamlet on the north road.'
  }
}

/** Morhal's state as it reaches Kethven (closing line of every Mission 2 epilogue). */
export function morhalState(ending: string): string {
  switch (ending) {
    case 'break':
      return 'In Morhal the doors stand open and the grief has not stopped; those who travel south carry its noise with them.'
    case 'contain':
      return 'In Morhal the water is closed and the forgetting has stopped spreading; the village keeps its quiet and does not ask what it cost.'
    case 'funeral':
      return 'In Morhal the new-cut names stand at the burial ground, and the village has begun to mourn at last.'
    case 'leave':
      return 'Behind you Morhal is still forgetting; the snow closed over your tracks the day you left.'
    default:
      return 'Morhal lies south down the road, its dead still waiting to be named.'
  }
}

/**
 * Mission 2 epilogue (docs/MISSION2_DESIGN.md): the three endings, NPC paragraphs
 * varying with what the traveller told and whom they helped, optional Echo lore,
 * and a closing line on Morhal from Mission 1's `ending`.
 */
export function epilogue2(ending: Ending2, f: V): { title: string; paragraphs: string[] } {
  const told = f['m2.told.innkeeper']
  const admitted = f['npc.carver_admitted']
  const carverSupports = f['npc.carver_support']
  const shrineSupports = f['npc.shrine_keeper_support']
  const wardenOpen = f['trust.warden'] >= 1 || f['clue.warden_confession']
  const echo = f['clue.echo_bridge']
    ? 'You do not tell Kethven you heard the bridge’s echo. Some truths belong to those who stood there.'
    : null
  const morhal = morhalState(f['ending'])
  switch (ending) {
    case 'release': {
      const warden = wardenOpen
        ? 'The warden stands at the back of the crowd. When the name is spoken he says it too, and his voice does not fail.'
        : 'The warden keeps the gatehouse shut through the whole of the rite.'
      const leader = shrineSupports
        ? 'At dusk the shrine-keeper leads Kethven to the way-shrine, speaks the carter’s name before the hamlet, and lets it go.'
        : 'At dusk the carver carries the finished road-stone to the shrine himself and speaks the name before the hamlet.'
      const innkeeper = told
        ? 'The innkeeper hears the truth of the bridge and weeps. After the funeral she sets out one cup, and the lamp burns for the living.'
        : 'The innkeeper comes to the funeral, but no one tells her how he died. She keeps his place laid when she comes home.'
      const carver = carverSupports
        ? 'The carver cuts the last stroke on the road-stone and sets down his chisel. "Let the road keep him," he says.'
        : 'The carver keeps to his lodge while the stone is finished without him; in the morning the unfinished marker is wrapped in cloth and put away.'
      const shrine = shrineSupports
        ? null
        : 'The shrine-keeper stands by the shaved road-stone and does not turn the four stones back. The rite has been kept, if not in order.'
      return {
        title: 'The name let go',
        paragraphs: [
          'Four stones stand in the order of the rite. Kethven gathers at the way-shrine, and the carter’s name is cut clean into the road-stone and spoken aloud.',
          leader,
          innkeeper,
          carver,
          shrine,
          warden,
          echo,
          morhal,
        ].filter((p): p is string => !!p),
      }
    }
    case 'keep': {
      const innkeeper = told
        ? 'The innkeeper knows now that he is not coming back. She keeps his place laid all the same, and finds she does not want to clear it.'
        : 'The innkeeper still sets his place and lights the lamp, waiting for a door that will not open.'
      const carver = admitted
        ? 'The carver runs his palm over the finished panel and does not speak. He does not need to.'
        : 'The carver sits by the finished panel with his chisel in his lap, and for once has nothing to add.'
      const shrine = shrineSupports
        ? 'The shrine-keeper stood ready to say the words. She watches the lodge door close, and does not turn the four stones.'
        : 'The shrine-keeper does not come to the lodge. The turning stones stay out of order, and the road-stone stays blank.'
      const warden = wardenOpen
        ? 'The warden brings a small stone of his own to the account stone and adds it to the heap. He sleeps better that night than he has in weeks.'
        : 'The warden stays inside the gatehouse, and the gate stays shut.'
      return {
        title: 'The kept name',
        paragraphs: [
          'You finish the last panel of the account stone. The carter’s name runs across the slab whole and unbroken, and the old carver sits down beside it like a man setting down a weight.',
          'In Kethven the bridge, the gate, the shrine and the great stone all hold him. The road-stone stays shaved and blank, and no lamp is put out.',
          innkeeper,
          carver,
          shrine,
          warden,
          echo,
          morhal,
        ].filter((p): p is string => !!p),
      }
    }
    case 'erase': {
      const innkeeper = told
        ? 'The innkeeper hears the truth and keeps it. That is the only stone she has left to hold him.'
        : 'The innkeeper keeps his place laid. No one has told her what happened on the bridge, and now no stone says it either.'
      const carver = admitted
        ? 'The carver watches you cut the last stroke and says nothing. He looks smaller without the name to hold.'
        : 'The carver sits in his lodge with the chisel in his lap and does not look up as you pass the door.'
      const shrine = shrineSupports
        ? 'The shrine-keeper sweeps the stone dust from the bridge and the shrine both, and sets the four turning stones quietly back in their places.'
        : 'The shrine-keeper looks at the raw stone and says only: "It will have to be cut again, or remembered."'
      const warden = wardenOpen
        ? 'The warden comes down from the gatehouse to watch the name go. He does not look sorry.'
        : 'The warden stays in the gatehouse with the gate barred, and lets no one in to see the bare stone.'
      return {
        title: 'The cut name',
        paragraphs: [
          'You take a chisel to the bridge parapet and the account stone, and cut the carter’s name out stroke by stroke. The old carver does not stop you. When it is done the stone is pale and raw, and the name is nowhere in Kethven but in the mouths of those who remember.',
          'The keeping stops. The carter’s road-stone is left shaved and blank, and whether he is remembered is left to the living.',
          innkeeper,
          carver,
          shrine,
          warden,
          echo,
          morhal,
        ].filter((p): p is string => !!p),
      }
    }
  }
}
