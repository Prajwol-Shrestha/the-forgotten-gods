import type { Condition } from '../game/facts'
import type { GameFacts } from './facts'
import type { ClueId } from './investigation'

/**
 * NPCs and conversations (systems §9–10). PLACEHOLDER WRITING: every line restates
 * GDD §12/§17 (villagers go blank, misremember or lie; the custodian is compassionate,
 * not a villain, L-12). Roles only: names wait for the naming system (LORE_PROPOSALS §8).
 * Rules (checked by tests): ≤ 2 lines per beat, ≤ 4 choices, every node reachable, an exit.
 */
export type NpcId = 'custodian' | 'widow' | 'elder' | 'hunter' | 'child'
type Key = keyof GameFacts & string
type C = Condition<GameFacts>

export type Effect = { set: Key; value: boolean | number | string } | { add: Key; by: number } | { clue: ClueId }

export interface Choice {
  text: string
  when?: C
  then?: Effect[]
  /** Next node; null ends the conversation. */
  goto: string | null
}

export interface DialogueNode {
  lines: { who: NpcId | 'traveller'; text: string }[]
  then?: Effect[]
  choices: Choice[]
  /** Evidence presentation (systems §7.3): clue → node; anything else → `default`. */
  present?: { clues: Partial<Record<ClueId, string>>; default: string; when?: C }
}

export interface NpcDef {
  role: string
  /** Where they stand: first matching rule wins (fact-driven behaviour, systems §9). */
  places: { when?: C; at: [x: number, z: number, facing: number] }[]
  colors: { skin: number; cloth: number }
  scale?: number
  /** First matching entry picks the opening node. */
  entry: { when?: C; node: string }[]
  nodes: Record<string, DialogueNode>
  barks: { when?: C; text: string }[]
}

const is = (fact: Key, value: boolean | number | string = true): C => ({ fact, op: '==', value })
const atLeast = (fact: Key, value: number): C => ({ fact, op: '>=', value })
/** After ending A or C the village gathers at the burial ground (consequence state). */
const mourning: C = { any: [{ fact: 'ending', op: '==', value: 'break' }, { fact: 'ending', op: '==', value: 'funeral' }] }
const bye: Choice = { text: 'Goodbye.', goto: null }
const back = (goto: string): Choice => ({ text: 'Something else…', goto })

export const npcs: Record<NpcId, NpcDef> = {
  custodian: {
    role: 'The custodian',
    places: [
      { when: mourning, at: [-13, -24.8, Math.PI] },
      { when: is('conclusion.memories_to_water'), at: [-14, -24.5, Math.PI] }, // grieving at the burial ground
      { at: [-8.6, -16.2, -Math.PI / 2] }, // in the hall
    ],
    colors: { skin: 0xd2c2a4, cloth: 0x3e3a46 },
    entry: [{ when: is('npc.custodian_support'), node: 'after' }, { when: is('clue.custodian_confession'), node: 'confessed' }, { node: 'greet' }],
    nodes: {
      greet: {
        lines: [{ who: 'custodian', text: 'Few travellers come in winter. The road is hard on them.' }],
        choices: [
          { text: 'What do you do here?', goto: 'role' },
          { text: 'Has anyone been beneath the mound?', goto: 'deny' },
          { text: '[Present evidence]', when: is('clue.custodian_denies'), goto: 'present' },
          bye,
        ],
      },
      role: { lines: [{ who: 'custodian', text: 'I keep the burial ground. The dead are my charge.' }], choices: [back('greet'), bye] },
      deny: {
        lines: [{ who: 'custodian', text: 'No one goes down there. Not in many years. Not even me.' }],
        then: [{ clue: 'custodian_denies' }],
        choices: [back('greet'), bye],
      },
      present: {
        lines: [{ who: 'traveller', text: 'You said no one goes below. What about this?' }],
        present: { clues: { mud_robes: 'caught', ritual_records: 'caught' }, default: 'shrug' },
        choices: [],
      },
      shrug: { lines: [{ who: 'custodian', text: "I don't see what that has to do with me." }], choices: [back('greet'), bye] },
      caught: {
        lines: [{ who: 'custodian', text: '…You have been in my hall.' }, { who: 'custodian', text: 'Yes. I go below. I have my reasons.' }],
        choices: [
          { text: 'Tell me what happened.', goto: 'account' },
          { text: 'You did this to them.', then: [{ set: 'npc.custodian_accused', value: true }, { add: 'trust.custodian', by: -2 }], goto: 'accused' },
        ],
      },
      accused: { lines: [{ who: 'custodian', text: 'You know nothing of what this village carried. Leave me.' }], choices: [bye] },
      account: {
        lines: [
          { who: 'custodian', text: 'The ice broke under the procession. The grief was more than the village could bear.' },
          { who: 'custodian', text: 'I found an old rite below. I only meant to ease it. It has not stopped.' },
        ],
        then: [{ clue: 'custodian_confession' }, { add: 'trust.custodian', by: 1 }],
        choices: [{ text: 'They could still be mourned properly.', when: is('conclusion.never_given_rites'), goto: 'support' }, bye],
      },
      confessed: {
        lines: [{ who: 'custodian', text: 'You again. I have told you what I did.' }],
        choices: [
          { text: 'They could still be mourned properly.', when: { all: [is('conclusion.never_given_rites'), { not: is('npc.custodian_accused') }] }, goto: 'support' },
          { text: 'Tell me again what happened.', goto: 'account' },
          bye,
        ],
      },
      support: {
        lines: [{ who: 'custodian', text: 'If their names could be found… I would lead the rites myself.' }],
        then: [{ set: 'npc.custodian_support', value: true }],
        choices: [bye],
      },
      after: { lines: [{ who: 'custodian', text: 'Find their names. I will be at the burial ground.' }], choices: [bye] },
    },
    barks: [
      { when: is('conclusion.memories_to_water'), text: 'I only wanted the pain to stop.' },
      { text: 'The snow covers everything, in the end.' },
    ],
  },

  widow: {
    role: 'The widow',
    places: [
      { when: mourning, at: [-11.4, -24.4, Math.PI] },{ at: [11.2, 10.4, Math.PI * 0.75] }],
    colors: { skin: 0xd9c8ae, cloth: 0x5d4b42 },
    entry: [{ node: 'greet' }],
    nodes: {
      greet: {
        lines: [{ who: 'widow', text: 'Come in from the cold. There is tea.' }],
        choices: [
          { text: 'Do you live alone?', goto: 'alone' },
          { text: '[Present evidence]', when: is('clue.widow_alone'), goto: 'present' },
          { text: 'Someone lived here with you.', when: { all: [is('conclusion.someone_missing'), { not: is('told.widow') }] }, goto: 'told' },
          bye,
        ],
      },
      alone: {
        lines: [{ who: 'widow', text: 'Always have. I never married.' }, { who: 'widow', text: 'I set two cups. Habit, I suppose.' }],
        then: [{ clue: 'widow_alone' }],
        choices: [back('greet'), bye],
      },
      present: {
        lines: [{ who: 'traveller', text: 'Then who is this?' }],
        present: { clues: { portrait: 'forgetting', two_cups: 'forgetting', letter: 'forgetting' }, default: 'puzzled' },
        choices: [],
      },
      puzzled: { lines: [{ who: 'widow', text: "I'm sorry, I don't follow." }], choices: [back('greet'), bye] },
      forgetting: {
        lines: [{ who: 'widow', text: 'Someone stood beside me there. I should know who.' }, { who: 'widow', text: 'Why can I not remember?' }],
        then: [{ clue: 'widow_forgetting' }, { add: 'trust.widow', by: 1 }],
        choices: [back('greet'), bye],
      },
      told: {
        lines: [{ who: 'widow', text: 'Then I will keep setting the cup. Until I remember.' }],
        then: [{ set: 'told.widow', value: true }, { add: 'trust.widow', by: 1 }],
        choices: [bye],
      },
    },
    barks: [{ text: 'Two cups. Always two.' }, { when: is('told.widow'), text: 'I keep almost remembering.' }],
  },

  elder: {
    role: 'The elder',
    places: [
      { when: mourning, at: [-12.4, -23.4, Math.PI * 0.9] },{ at: [3.5, 23.8, Math.PI] }],
    colors: { skin: 0xcdbca0, cloth: 0x4a5640 },
    entry: [{ node: 'greet' }],
    nodes: {
      greet: {
        lines: [{ who: 'elder', text: 'Our lineage is carved on that wall. Every name of it.' }],
        then: [{ clue: 'elder_lineage' }],
        choices: [
          { text: '[Present evidence]', goto: 'present' },
          { text: 'The village gave its memories to the water.', when: { all: [is('conclusion.memories_to_water'), { not: is('told.elder') }] }, goto: 'told' },
          bye,
        ],
      },
      present: {
        lines: [{ who: 'traveller', text: 'Look at this.' }],
        present: { clues: { lineage_gaps: 'gaps', blank_marker: 'gaps' }, default: 'dismiss' },
        choices: [],
      },
      dismiss: { lines: [{ who: 'elder', text: 'That means nothing to me.' }], choices: [back('greet'), bye] },
      gaps: {
        lines: [{ who: 'elder', text: 'There should be names there. I carved them myself.' }, { who: 'elder', text: 'And I cannot say whose they were.' }],
        then: [{ clue: 'elder_forgetting' }, { add: 'trust.elder', by: 1 }],
        choices: [back('greet'), bye],
      },
      told: {
        lines: [{ who: 'elder', text: 'Then we owe the dead what they were never given.' }],
        then: [{ set: 'told.elder', value: true }],
        choices: [{ text: 'Would you stand with them?', when: atLeast('trust.elder', 1), goto: 'support' }, bye],
      },
      support: {
        lines: [{ who: 'elder', text: 'Find their names, and I will lead the village to the stones.' }],
        then: [{ set: 'npc.elder_support', value: true }],
        choices: [bye],
      },
    },
    barks: [{ text: 'Every name. Every one of them.' }],
  },

  hunter: {
    role: 'The hunter',
    places: [
      { when: mourning, at: [-9.8, -24, Math.PI * 1.1] },{ at: [31.2, 21.6, Math.PI * 0.6] }],
    colors: { skin: 0xc9b393, cloth: 0x5a4a32 },
    entry: [{ node: 'greet' }],
    nodes: {
      greet: {
        lines: [{ who: 'hunter', text: 'Mind the traps.' }],
        choices: [
          { text: 'Anything strange out here?', goto: 'foxes' },
          { text: '[Present evidence]', when: is('clue.hunter_foxes'), goto: 'present' },
          { text: 'Is there another way beneath the mound?', when: { all: [atLeast('trust.hunter', 1), { not: is('npc.hunter_path_shown') }] }, goto: 'path' },
          bye,
        ],
      },
      foxes: { lines: [{ who: 'hunter', text: 'Foxes take my catches. Nothing else.' }], then: [{ clue: 'hunter_foxes' }], choices: [back('greet'), bye] },
      present: {
        lines: [{ who: 'traveller', text: 'Foxes did this?' }],
        present: { clues: { shredded_nets: 'pale', hunter_traps: 'pale' }, default: 'shrug' },
        choices: [],
      },
      shrug: { lines: [{ who: 'hunter', text: 'What of it?' }], choices: [back('greet'), bye] },
      pale: {
        lines: [{ who: 'hunter', text: 'Not foxes. Pale things, out of the lake.' }, { who: 'hunter', text: 'They keep away from light. Mostly.' }],
        then: [{ clue: 'hunter_pale' }, { add: 'trust.hunter', by: 1 }],
        choices: [back('greet'), bye],
      },
      path: {
        lines: [{ who: 'hunter', text: 'There is an old way in, behind the stones. I will open it. Keep it quiet.' }],
        then: [{ set: 'npc.hunter_path_shown', value: true }],
        choices: [bye],
      },
    },
    barks: [{ text: 'Quiet. Something moved on the ice.' }, { when: is('npc.hunter_path_shown'), text: 'Go carefully down there.' }],
  },

  child: {
    role: 'The child',
    places: [
      { when: mourning, at: [-10.8, -23, Math.PI] },{ at: [4.2, 1.6, -Math.PI / 4] }],
    colors: { skin: 0xe0cfb4, cloth: 0x7a5a5a },
    scale: 0.68,
    entry: [{ node: 'greet' }],
    nodes: {
      greet: {
        lines: [{ who: 'child', text: 'Nobody lives in the empty house.' }],
        choices: [{ text: 'Who is nobody?', goto: 'nobody' }, bye],
      },
      nobody: {
        lines: [{ who: 'child', text: 'Nobody. I carved them, so I would not forget.' }],
        then: [{ clue: 'child_nobody' }, { add: 'trust.child', by: 1 }],
        choices: [bye],
      },
    },
    barks: [{ text: 'Do you see them too?' }],
  },
}
