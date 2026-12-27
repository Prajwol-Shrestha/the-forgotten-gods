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
 * PLACEHOLDER TEXT: every line paraphrases GAME_DESIGN_DOCUMENT.md §17.3 ("what the
 * player can find") so the greybox can be explored. No new canon; final writing,
 * clues and notice points come with the investigation work (Stage 5).
 */
const P = 'Placeholder. '

export const interactables = {
  // --- Village ------------------------------------------------------------
  waystation_letter: { zone: 'village', clue: 'letter', kind: 'read', label: 'letter', title: 'A letter at the waystation', text: `${P}A letter addressed to a villager no one in Morhal admits existed. The mission's first question.` },
  burial_blank_marker: { zone: 'village', clue: 'blank_marker', kind: 'inspect', label: 'grave marker', title: 'A blank grave marker', text: `${P}The marker's face is blank where a name should be.` },
  burial_chisel_marks: { zone: 'village', clue: 'chisel_marks', kind: 'inspect', label: 'grave marker', title: 'Fresh chisel marks', text: `${P}Fresh chisel marks: something carved here was recently removed.` },
  standing_stone: { zone: 'village', use: 'funeral', useWhen: { all: [endings.funeral, { fact: 'ending', op: '==', value: '' }] }, useVerb: 'Begin the rites at', kind: 'inspect', label: 'standing stone', title: 'Standing stone', text: `${P}One of the standing stones ringing the burial mound.` },
  widow_cups: { zone: 'village', clue: 'two_cups', kind: 'inspect', label: 'table', title: 'Two cups', text: `${P}Two cups set out on the widow's table, as if someone else still lives here.` },
  widow_portrait: { zone: 'village', clue: 'portrait', kind: 'inspect', label: 'portrait', title: 'A painted-over portrait', text: `${P}A portrait with one figure painted over.` },
  forgotten_table: { zone: 'village', clue: 'forgotten_home', kind: 'inspect', label: 'table', title: 'A furnished home', text: `${P}A fully furnished home that the villagers walk past as if it were empty.` },
  hall_records: { zone: 'village', clue: 'ritual_records', kind: 'read', label: 'records', title: 'Copied ritual records', text: `${P}Ritual records copied from the sanctuary, in the custodian's hand.` },
  hall_robes: { zone: 'village', clue: 'mud_robes', kind: 'inspect', label: 'robes', title: 'Mud-stained robes', text: `${P}The custodian's robes, stained with dark mud.` },
  hall_journal: { zone: 'village', clue: 'custodian_journal', kind: 'read', label: 'journal', title: "The custodian's journal", text: `${P}A private journal, written with grief.` },
  elder_carvings: { zone: 'village', clue: 'lineage_gaps', kind: 'inspect', label: 'carvings', title: 'Lineage carvings', text: `${P}Lineage carvings with gaps where names should be.` },
  lake_nets: { zone: 'village', clue: 'shredded_nets', kind: 'inspect', label: 'nets', title: 'Shredded nets', text: `${P}Fishing nets, shredded.` },
  broken_ice: { zone: 'village', clue: 'broken_ice', kind: 'inspect', label: 'broken ice', title: 'The broken ice', text: `${P}Where the ice broke under the funeral procession.` },
  well_water: { zone: 'village', clue: 'well_stillness', kind: 'inspect', label: 'well', title: 'The village well', text: `${P}An odd stillness in the water.` },
  well_channel: { zone: 'village', clue: 'well_channel', kind: 'inspect', label: 'channel', title: 'Stone channel', text: `${P}A stone channel running from the well toward the burial mound.` },
  hunter_traps: { zone: 'village', clue: 'hunter_traps', kind: 'inspect', label: 'traps', title: "The hunter's traps", text: `${P}Traps, and a pale shed skin.` },
  circle_carving: { zone: 'village', clue: 'circle_carving', kind: 'read', label: 'inscription', title: 'Carved stone', text: `${P}A carving older than the village. The inscription trails off.` },
  // --- Sanctuary ----------------------------------------------------------
  relic: { zone: 'sanctuary', clue: 'relic', kind: 'inspect', label: 'relic', title: 'The relic', text: `${P}The relic rests on its plinth.` },
  burial_niche: { zone: 'sanctuary', clue: 'burial_niche', kind: 'inspect', label: 'burial niche', title: 'Burial niche', text: `${P}One of the burial niches of the upper hall.` },
  sealed_records: { zone: 'sanctuary', clue: 'sealed_records', kind: 'read', label: 'records', title: 'Sealed records', text: `${P}Old sealed records, partly legible.` },
  sluice_gate: { zone: 'sanctuary', clue: 'sluice_gate', use: 'sluice', useWhen: { fact: 'ending', op: '==', value: '' }, useVerb: 'Work', kind: 'inspect', label: 'sluice gates', title: 'Sluice gates', text: `${P}Three gates: lake, well and pool. Scratched beside the levers: "shut the lake, open the rest to empty the stair."` },
  marks_door: { zone: 'sanctuary', clue: 'marks_door', use: 'marks_door', useWhen: { fact: 'puzzle.marks_open', op: '==', value: false }, useVerb: 'Set the stones on', kind: 'inspect', label: 'door', title: 'The inner door', text: `${P}Six stones set above the door, each waiting for a household mark.` },
  deep_pool: { zone: 'sanctuary', clue: 'deep_pool', use: 'seal', useWhen: { all: [endings.break, { fact: 'ending', op: '==', value: '' }] }, useVerb: 'Reach for the seal in', kind: 'inspect', label: 'pool', title: 'The deepest pool', text: `${P}Still, dark water.` },
} satisfies Record<string, InteractableDef>

export type InteractableId = keyof typeof interactables

export function interactablesIn(zone: string): string[] {
  return Object.entries(interactables).filter(([, d]) => d.zone === zone).map(([id]) => id)
}
