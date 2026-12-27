import type { Condition } from '../game/facts'
import type { GameFacts } from './facts'

/**
 * Mission 1 investigation content (GDD §9, §17; systems §7). PLACEHOLDER WRITING:
 * every clue paraphrases GDD §17.3, and the conclusions restate §17.2/§17.4. The
 * clue → conclusion graph itself is a [PROPOSAL] for the greybox playtest (Stage 5 gate).
 * Echo and Testimony clues arrive with their systems (Stages 6–7) and add routes.
 */
export type ClueType = 'object' | 'document' | 'observation' | 'echo' | 'testimony'

export interface ClueDef {
  type: ClueType
  title: string
  /** Journal line. */
  text: string
}

export const clues = {
  letter: { type: 'document', title: 'An unclaimed letter', text: 'A letter at the waystation, for a villager no one admits existed.' },
  blank_marker: { type: 'observation', title: 'A blank marker', text: 'A grave marker with no name where a name should be.' },
  chisel_marks: { type: 'observation', title: 'Fresh chisel marks', text: 'Something carved on a marker was recently cut away.' },
  lantern_names: { type: 'observation', title: 'Names in raking light', text: 'Under the raised lantern, worn names show on the markers.' },
  two_cups: { type: 'object', title: 'Two cups', text: "Two cups on the widow's table, as if someone else lives there." },
  portrait: { type: 'object', title: 'A painted-over portrait', text: "One figure in the widow's portrait has been painted over." },
  forgotten_home: { type: 'observation', title: 'A home no one sees', text: 'A furnished house the villagers walk past as if it were empty.' },
  ritual_records: { type: 'document', title: 'Copied ritual records', text: "Ritual records copied from the sanctuary, in the custodian's hand." },
  mud_robes: { type: 'object', title: 'Mud-stained robes', text: "The custodian's robes, stained with dark mud." },
  custodian_journal: { type: 'document', title: "The custodian's journal", text: 'A private journal, written with grief.' },
  lineage_gaps: { type: 'object', title: 'Gaps in the lineage', text: "The elder's lineage carvings have gaps where names should be." },
  shredded_nets: { type: 'object', title: 'Shredded nets', text: 'Fishing nets torn apart at the shore.' },
  broken_ice: { type: 'observation', title: 'The broken ice', text: 'The place where the ice broke under a procession.' },
  well_stillness: { type: 'observation', title: 'Still water', text: 'The well water is oddly still.' },
  well_channel: { type: 'observation', title: 'A channel to the mound', text: 'A stone channel runs from the well toward the burial mound.' },
  hunter_traps: { type: 'object', title: 'Traps and a pale skin', text: "The hunter's traps, and a pale shed skin." },
  circle_carving: { type: 'document', title: 'An older carving', text: 'A carving older than the village; its inscription trails off.' },
  relic: { type: 'object', title: 'The relic', text: 'The relic on its plinth in the upper hall.' },
  burial_niche: { type: 'object', title: 'Burial niches', text: 'Old burial niches in the upper hall.' },
  sealed_records: { type: 'document', title: 'Sealed records', text: 'Old sealed records, partly legible, about the rite.' },
  sluice_gate: { type: 'observation', title: 'The sluice', text: 'Gates and channels joining the lake to the pools.' },
  marks_door: { type: 'observation', title: 'Six mark-stones', text: 'Six stones above the inner door, each waiting for a household mark.' },
  deep_pool: { type: 'observation', title: 'The deepest pool', text: 'The still, dark pool at the heart of the rite.' },
  // Testimony (dialogue.ts). Statements, and what presenting evidence against them revealed.
  custodian_denies: { type: 'testimony', title: 'The custodian: "No one goes below"', text: 'The custodian says no one has been beneath the mound in years.' },
  custodian_confession: { type: 'testimony', title: "The custodian's account", text: 'The custodian led the rite below, to ease the village\'s grief.' },
  widow_alone: { type: 'testimony', title: 'The widow: "Always alone"', text: 'The widow says she has always lived alone and never married.' },
  widow_forgetting: { type: 'testimony', title: 'The widow cannot remember', text: 'Shown the evidence, the widow is distressed: she should know who it was, and cannot.' },
  elder_lineage: { type: 'testimony', title: 'The elder: "Every name is there"', text: 'The elder says the lineage carvings are complete.' },
  elder_forgetting: { type: 'testimony', title: 'The elder sees the gaps', text: 'The elder carved those names himself, and cannot recall them.' },
  hunter_foxes: { type: 'testimony', title: 'The hunter: "Only foxes"', text: 'The hunter says foxes take his catches, nothing else.' },
  hunter_pale: { type: 'testimony', title: 'Pale things from the lake', text: 'The hunter admits pale creatures come from the lake, and shy from light.' },
  child_nobody: { type: 'testimony', title: 'The child\'s "nobody"', text: 'The child carved a figure of "nobody".' },
  // Echo (resonance): fragments seen at Echo sites with the relic.
  echo_procession: { type: 'echo', title: 'Echo: the procession', text: 'A frozen moment on the ice: the procession walking as the ice gives way. Their cloaks bear household marks, in order: hook, ring, cross, wave, two lines, triangle.' },
  echo_pool: { type: 'echo', title: 'Echo: the seal', text: 'A frozen moment at the deepest pool: a stone set into the water, holding something closed.' },
} as const satisfies Record<string, ClueDef>

export type ClueId = keyof typeof clues

export interface ConclusionDef {
  title: string
  /** Each route is a 2–3 clue set that reaches this conclusion (GDD §9: ≥ 2 routes). */
  routes: readonly (readonly ClueId[])[]
  /** Plausible but wrong: tentative, overturned once any of these conclusion ids is reached (checked by tests). */
  overturnedBy?: readonly string[]
}

export const conclusions = {
  someone_missing: {
    title: 'Someone is missing, and the village does not know it',
    routes: [['letter', 'two_cups'], ['letter', 'portrait'], ['two_cups', 'portrait'], ['widow_alone', 'two_cups'], ['widow_forgetting', 'letter'], ['child_nobody', 'portrait']],
  },
  names_removed: {
    title: 'The names were taken from the graves',
    routes: [['blank_marker', 'chisel_marks'], ['chisel_marks', 'lineage_gaps'], ['blank_marker', 'lantern_names'], ['elder_forgetting', 'chisel_marks']],
  },
  procession_drowned: {
    title: 'A funeral procession drowned when the ice broke',
    routes: [['broken_ice', 'forgotten_home'], ['broken_ice', 'lineage_gaps'], ['broken_ice', 'shredded_nets', 'blank_marker'], ['echo_procession', 'broken_ice']],
  },
  custodian_beneath: {
    title: 'The custodian goes beneath the mound',
    routes: [['ritual_records', 'mud_robes'], ['mud_robes', 'well_channel'], ['ritual_records', 'well_channel'], ['custodian_denies', 'mud_robes']],
  },
  custodian_concealing: {
    title: 'The custodian is hiding a crime',
    routes: [['chisel_marks', 'ritual_records'], ['chisel_marks', 'mud_robes']],
    overturnedBy: ['memories_to_water', 'never_given_rites'],
  },
  memories_to_water: {
    title: 'The village gave its memories to the water',
    routes: [['custodian_journal', 'sealed_records'], ['ritual_records', 'deep_pool'], ['custodian_journal', 'deep_pool'], ['custodian_confession', 'custodian_journal']],
  },
  forgetting_travels: {
    title: 'The forgetting travels through the water',
    routes: [['well_stillness', 'sluice_gate'], ['well_channel', 'sluice_gate'], ['well_stillness', 'well_channel', 'deep_pool']],
  },
  seal_holds: {
    title: 'The seal holds the rite',
    routes: [['sealed_records', 'deep_pool'], ['sealed_records', 'relic'], ['echo_pool', 'sealed_records']],
  },
  never_given_rites: {
    title: 'The drowned were never given their rites',
    routes: [['custodian_journal', 'blank_marker'], ['custodian_journal', 'forgotten_home'], ['burial_niche', 'blank_marker'], ['custodian_confession', 'blank_marker']],
  },
} as const satisfies Record<string, ConclusionDef>

export type ConclusionId = keyof typeof conclusions

/** Markers whose worn names the lantern reveals (build_village.py "named" markers). */
export const NAME_MARKERS = ['marker_0_0', 'marker_0_1', 'marker_0_2', 'marker_0_3', 'marker_0_4', 'marker_1_0'] as const
export type NameMarker = (typeof NAME_MARKERS)[number]

const concluded = (id: ConclusionId): Condition<GameFacts> => ({ fact: `conclusion.${id}`, op: '==', value: true })

export interface SubQuestion {
  question: string
  answeredBy: ConclusionId
  /** Hint ladder: points at the missing *kind* of clue (GDD §9). */
  hint: string
  /** Shown in the journal once this holds (default: from the start). */
  when?: Condition<GameFacts>
}

/** Quest: one main question with sub-questions (systems §8). Current state is derived from facts. */
export const mainQuest = {
  question: "What happened to this village's dead?",
  parts: [
    { question: 'Who is missing?', answeredBy: 'someone_missing', hint: "A letter, or the things left in the widow's house, may say who." },
    { question: 'What happened to the names on the graves?', answeredBy: 'names_removed', hint: 'Look closely at the markers, by daylight and by lantern.' },
    { question: 'How did they die?', answeredBy: 'procession_drowned', hint: 'The lake shore holds the answer.' },
    { question: 'Where does the custodian go?', answeredBy: 'custodian_beneath', hint: "The custodian's hall holds their papers and clothes." },
    { question: 'What did the village do?', answeredBy: 'memories_to_water', hint: "The custodian's own words, and the records beneath the mound.", when: concluded('custodian_beneath') },
    { question: 'How does the forgetting spread?', answeredBy: 'forgetting_travels', hint: 'Follow the water: the well, its channel, the sluice.', when: concluded('custodian_beneath') },
    { question: 'What holds the rite?', answeredBy: 'seal_holds', hint: 'The sealed records, and what lies at the bottom.', when: concluded('custodian_beneath') },
    { question: 'Were the dead mourned?', answeredBy: 'never_given_rites', hint: "The custodian's journal, set beside the graves." },
  ] satisfies SubQuestion[],
}

/** Failed connections before journal hints appear on their own. */
export const HINT_AFTER_FAILURES = 3

/** Zone doors that need a conclusion (keyed by TRIG_ id). Second route: the hunter shows a hidden path (trust). */
export const doorGates: Record<string, { when: Condition<GameFacts>; barred: string }> = {
  sanctuary: {
    when: {
      all: [
        { any: [concluded('custodian_beneath'), { fact: 'npc.hunter_path_shown', op: '==', value: true }] },
        { not: { fact: 'ending', op: '==', value: 'contain' } }, // contained: the sanctuary stays sealed
      ],
    },
    barred: 'The door beneath the mound will not open. Who goes down there?',
  },
}

/**
 * Ending availability (GDD §17.4), derived from facts. Ending C also needs
 * the custodian's or the elder's support (dialogue.ts).
 */
export const endings: Record<'break' | 'contain' | 'funeral' | 'leave', Condition<GameFacts>> = {
  break: { all: [concluded('memories_to_water'), concluded('seal_holds')] },
  contain: { all: [concluded('memories_to_water'), concluded('forgetting_travels')] },
  funeral: {
    all: [
      concluded('memories_to_water'),
      concluded('never_given_rites'),
      { count: NAME_MARKERS.map((m) => `name.${m}` as const), atLeast: 3 },
      { any: [{ fact: 'npc.custodian_support', op: '==', value: true }, { fact: 'npc.elder_support', op: '==', value: true }] },
    ],
  },
  leave: { all: [] },
}
