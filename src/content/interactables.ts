import type { Condition } from '../game/facts'
import type { facts } from './facts'
import { endings, type ClueId } from './investigation'

/** Handled kinds so far; use/talk/pickup/echo/ending arrive with their systems. */
export type InteractKind = 'inspect' | 'read'

export interface InteractableDef {
  /** Zone whose level must contain `INT_<id>` (cross-checked both ways by the validator). */
  zone: string
  kind: InteractKind
  /** Prompt noun: "Inspect <label>" / "Read <label>". */
  label: string
  title: string
  text: string
  /** Opens a puzzle or ending action instead of the inspect view, while `useWhen` holds. */
  use?: 'marks_door' | 'sluice' | 'seal' | 'funeral'
  useWhen?: Condition<typeof facts>
  /** Prompt verb for `use`. */
  useVerb?: string
  /** Clue recorded when opened (investigation.ts). */
  clue?: ClueId
  /** Only interactable while this holds (architecture §7). */
  when?: Condition<typeof facts>
}

/**
 * Mission 1 object writing, built on GAME_DESIGN_DOCUMENT.md §17.2–17.3. Roles only (no names,
 * LORE_PROPOSALS §8); what stays unexplained (§17.2) stays unexplained. Household marks named
 * here must match resonance.ts markSources.
 */

export const interactables = {
  // --- Village ------------------------------------------------------------
  waystation_letter: { zone: 'village', clue: 'letter', kind: 'read', label: 'letter', title: 'A letter at the waystation', text: "Folded and re-folded, the seal long cracked. It is addressed to someone \"at the third house past the well, Morhal\". The waystation keeper's note on the back says no one by that name could be found. Someone has written beneath it, in a shakier hand: \"Ask again. Someone must know them.\"" },
  burial_blank_marker: { zone: 'village', clue: 'blank_marker', kind: 'inspect', label: 'grave marker', title: 'A blank grave marker', text: "A grave marker, old and weathered at the edges but smooth and pale across its face, as if the stone itself had forgotten. Low on its side, half under the snow, a household mark is still cut deep: a cross." },
  burial_chisel_marks: { zone: 'village', clue: 'chisel_marks', kind: 'inspect', label: 'grave marker', title: 'Fresh chisel marks', text: "The face of this marker has been worked recently. Bright stone shows through the lichen in long strokes, and stone dust still lies in the cracks where the snow has not reached. Whatever was carved here was cut away carefully, by someone who knew how." },
  standing_stone: { zone: 'village', use: 'funeral', useWhen: { all: [endings.funeral, { fact: 'ending', op: '==', value: '' }] }, useVerb: 'Begin the rites at', kind: 'inspect', label: 'standing stone', title: 'Standing stone', text: "One of the carved stones that ring the burial mound, taller than a man, its spirals worn almost smooth. Fresh wax has dripped down one side, and someone has swept the snow from its foot." },
  widow_cups: { zone: 'village', clue: 'two_cups', kind: 'inspect', label: 'table', title: 'Two cups', text: "Two cups set side by side on a scrubbed table, a pot of tea gone cold between them. One is chipped and well used. The other is clean, waiting. By the door stand a pair of men's boots, too big for anyone who lives here, oiled against the winter." },
  widow_portrait: { zone: 'village', clue: 'portrait', kind: 'inspect', label: 'portrait', title: 'A painted-over portrait', text: "A small painted portrait over the hearth: the widow, younger, smiling at someone beside her. That someone has been painted over in brown, carefully, to the edge of her sleeve. In the frame's corner, a household mark is scratched into the wood: two lines." },
  forgotten_table: { zone: 'village', clue: 'forgotten_home', kind: 'inspect', label: 'table', title: 'A furnished home', text: "A home kept as if its family stepped out an hour ago. Bowls for four, bread gone to stone, a child's mittens drying by a hearth that went cold long ago. Snow has drifted in under the door and no one has swept it. Carved over the lintel and stitched into the blankets are three household marks: a ring, a hook and a wave." },
  hall_records: { zone: 'village', clue: 'ritual_records', kind: 'read', label: 'records', title: 'Copied ritual records', text: "Loose pages copied in a careful hand from something much older. A rite \"for a people too wounded to go on\": the names of the grieving given to still water, so that grief may sleep. The copyist has underlined one line twice: \"the water keeps what it is given.\"" },
  hall_robes: { zone: 'village', clue: 'mud_robes', kind: 'inspect', label: 'robes', title: 'Mud-stained robes', text: "The custodian's ceremonial robes, hung to dry by the fire. The hem is caked with dark, fine mud, nothing like the snow-melt in the village lanes. It smells of cold stone and standing water." },
  hall_journal: { zone: 'village', clue: 'custodian_journal', kind: 'read', label: 'journal', title: "The custodian's journal", text: "A private journal. The early pages are ordinary: snowfall, repairs, the names of the sick. Then: \"The ice took them all at once. I have never heard a village make that sound.\" And later: \"The old rite would let them rest. Let us all rest. I will lead it myself, and carry the weight of it.\" The last pages are blotted, as if written while weeping: \"Why can't I remember who I did it for?\"" },
  elder_carvings: { zone: 'village', clue: 'lineage_gaps', kind: 'inspect', label: 'carvings', title: 'Lineage carvings', text: "A long beam carved with the village's lineage, generation upon generation, each name joined to its parents by a cut line. Near the bottom, the lines run on to nothing: smooth gaps where names belong, still joined to the families around them. One gap carries a household mark: a triangle." },
  lake_nets: { zone: 'village', clue: 'shredded_nets', kind: 'inspect', label: 'nets', title: 'Shredded nets', text: "Fishing nets hung on frames along the shore, torn open from the inside. The strands are not cut but stretched and burst, as if something large and pale pushed through. A few long, colourless scales are caught in the knots." },
  broken_ice: { zone: 'village', clue: 'broken_ice', kind: 'inspect', label: 'broken ice', title: 'The broken ice', text: "Here the lake ice has refrozen in a rough, scarred patch, darker than the ice around it. Reeds and a torn strip of mourning cloth are locked into it. Footprints in old snow lead out from the shore and stop." },
  well_water: { zone: 'village', clue: 'well_stillness', kind: 'inspect', label: 'well', title: 'The village well', text: "The well water lies utterly still. Wind moves the snow across the square, but nothing moves on its surface, not even when you drop a pebble. The ripples die at once, as if the water does not want to be disturbed." },
  well_channel: { zone: 'village', clue: 'well_channel', kind: 'inspect', label: 'channel', title: 'Stone channel', text: "A stone channel, old and partly buried, runs from the base of the well across the square and under the snow toward the burial mound. Frost has not formed on it. Somewhere below, water is moving." },
  hunter_traps: { zone: 'village', clue: 'hunter_traps', kind: 'inspect', label: 'traps', title: "The hunter's traps", text: "Steel traps hang from the lodge wall, several of them sprung and bent open. Pinned beside them is a pale, shed skin, longer than a man is tall and thin as paper, with no fur and no colour at all." },
  circle_carving: { zone: 'village', clue: 'circle_carving', kind: 'read', label: 'inscription', title: 'Carved stone', text: "A ring of stones older than anything in the village, half-swallowed by the forest. One bears a carving in a script no one in Morhal reads anymore. Its last line breaks off mid-word, as if the carver was stopped, or chose not to finish: \"Do not keep the whole of it, for the whole of it…\"" },
  // --- Sanctuary ----------------------------------------------------------
  relic: { zone: 'sanctuary', clue: 'relic', kind: 'inspect', label: 'relic', title: 'The relic', text: "A small object of dark stone and tarnished silver, resting in a hollow worn smooth by many hands. It is cold, and when you lift it the air around you seems to hold its breath." },
  burial_niche: { zone: 'sanctuary', clue: 'burial_niche', kind: 'inspect', label: 'burial niche', title: 'Burial niche', text: "Burial niches cut into the rock, row after row, far older than Morhal. Each holds dust and a single offering of a clasp, a comb or a cup, laid out with care in the old way of Elyndra's rites, which let the dead go finished and whole." },
  sealed_records: { zone: 'sanctuary', clue: 'sealed_records', kind: 'read', label: 'records', title: 'Sealed records', text: "Records sealed in wax and lead, from a people who kept the waters long before the village. Most of it is lost to damp. What remains describes the rite: what is given to the water is held, not destroyed, and \"a stone set in the deepest pool binds the giving\". Lift the stone, it says, and the water gives back all it holds at once." },
  sluice_gate: { zone: 'sanctuary', clue: 'sluice_gate', use: 'sluice', useWhen: { fact: 'ending', op: '==', value: '' }, useVerb: 'Work', kind: 'inspect', label: 'sluice gates', title: 'Sluice gates', text: "Three iron-bound gates control the channels: one from the lake, one from the well, one from the pools below. Scratched into the stone beside the levers, in the custodian's hand: \"shut the lake, open the rest to empty the stair.\"" },
  marks_door: { zone: 'sanctuary', clue: 'marks_door', use: 'marks_door', useWhen: { fact: 'puzzle.marks_open', op: '==', value: false }, useVerb: 'Set the stones on', kind: 'inspect', label: 'door', title: 'The inner door', text: "A heavy inner door with six round stones set above it, each turned to a blank face. Each stone can be turned to show a household mark. Beneath them is carved: \"They walk to their rest in the order they walked from life.\"" },
  deep_pool: { zone: 'sanctuary', clue: 'deep_pool', use: 'seal', useWhen: { all: [endings.break, { fact: 'ending', op: '==', value: '' }] }, useVerb: 'Reach for the seal in', kind: 'inspect', label: 'pool', title: 'The deepest pool', text: "The deepest pool lies black and perfectly still. Far below, something pale is set into the floor: a carved stone, holding the water closed like a lid. And under everything, so low you feel it more than hear it, a sound." },
} satisfies Record<string, InteractableDef>

export type InteractableId = keyof typeof interactables

export function interactablesIn(zone: string): string[] {
  return Object.entries(interactables).filter(([, d]) => d.zone === zone).map(([id]) => id)
}
