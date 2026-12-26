import type { Condition } from '../game/facts'
import type { facts } from './facts'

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
  waystation_letter: { zone: 'village', kind: 'read', label: 'letter', title: 'A letter at the waystation', text: `${P}A letter addressed to a villager no one in Morhal admits existed. The mission's first question.` },
  burial_blank_marker: { zone: 'village', kind: 'inspect', label: 'grave marker', title: 'A blank grave marker', text: `${P}The marker's face is blank where a name should be.` },
  burial_chisel_marks: { zone: 'village', kind: 'inspect', label: 'grave marker', title: 'Fresh chisel marks', text: `${P}Fresh chisel marks: something carved here was recently removed.` },
  standing_stone: { zone: 'village', kind: 'inspect', label: 'standing stone', title: 'Standing stone', text: `${P}One of the standing stones ringing the burial mound.` },
  widow_cups: { zone: 'village', kind: 'inspect', label: 'table', title: 'Two cups', text: `${P}Two cups set out on the widow's table, as if someone else still lives here.` },
  widow_portrait: { zone: 'village', kind: 'inspect', label: 'portrait', title: 'A painted-over portrait', text: `${P}A portrait with one figure painted over.` },
  forgotten_table: { zone: 'village', kind: 'inspect', label: 'table', title: 'A furnished home', text: `${P}A fully furnished home that the villagers walk past as if it were empty.` },
  hall_records: { zone: 'village', kind: 'read', label: 'records', title: 'Copied ritual records', text: `${P}Ritual records copied from the sanctuary, in the custodian's hand.` },
  hall_journal: { zone: 'village', kind: 'read', label: 'journal', title: "The custodian's journal", text: `${P}A private journal, written with grief.` },
  elder_carvings: { zone: 'village', kind: 'inspect', label: 'carvings', title: 'Lineage carvings', text: `${P}Lineage carvings with gaps where names should be.` },
  lake_nets: { zone: 'village', kind: 'inspect', label: 'nets', title: 'Shredded nets', text: `${P}Fishing nets, shredded.` },
  broken_ice: { zone: 'village', kind: 'inspect', label: 'broken ice', title: 'The broken ice', text: `${P}Where the ice broke under the funeral procession.` },
  well_water: { zone: 'village', kind: 'inspect', label: 'well', title: 'The village well', text: `${P}An odd stillness in the water.` },
  well_channel: { zone: 'village', kind: 'inspect', label: 'channel', title: 'Stone channel', text: `${P}A stone channel running from the well toward the burial mound.` },
  hunter_traps: { zone: 'village', kind: 'inspect', label: 'traps', title: "The hunter's traps", text: `${P}Traps, and a pale shed skin.` },
  circle_carving: { zone: 'village', kind: 'read', label: 'inscription', title: 'Carved stone', text: `${P}A carving older than the village. The inscription trails off.` },
  // --- Sanctuary ----------------------------------------------------------
  relic: { zone: 'sanctuary', kind: 'inspect', label: 'relic', title: 'The relic', text: `${P}The relic rests on its plinth.` },
  burial_niche: { zone: 'sanctuary', kind: 'inspect', label: 'burial niche', title: 'Burial niche', text: `${P}One of the burial niches of the upper hall.` },
  sealed_records: { zone: 'sanctuary', kind: 'read', label: 'records', title: 'Sealed records', text: `${P}Old sealed records, partly legible.` },
  sluice_gate: { zone: 'sanctuary', kind: 'inspect', label: 'sluice gate', title: 'Sluice gate', text: `${P}A gate across the water channel.` },
  marks_door: { zone: 'sanctuary', kind: 'inspect', label: 'door', title: 'The inner door', text: `${P}Six stones set above the door, each waiting for a household mark.` },
  deep_pool: { zone: 'sanctuary', kind: 'inspect', label: 'pool', title: 'The deepest pool', text: `${P}Still, dark water.` },
} satisfies Record<string, InteractableDef>

export type InteractableId = keyof typeof interactables

export function interactablesIn(zone: string): string[] {
  return Object.entries(interactables).filter(([, d]) => d.zone === zone).map(([id]) => id)
}
