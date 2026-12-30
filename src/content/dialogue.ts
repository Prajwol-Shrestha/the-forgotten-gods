import type { Condition } from "../game/facts";
import type { GameFacts } from "./facts";
import type { ClueId } from "./investigation";

/**
 * NPCs and conversations (systems §9–10). Writing follows
 * GDD §12/§17 (villagers go blank, misremember or lie; the custodian is compassionate,
 * not a villain, L-12). Roles only: names wait for the naming system (LORE_PROPOSALS §8).
 * Rules (checked by tests): ≤ 2 lines per beat, ≤ 5 choices (keys 1–5), every node reachable, an exit.
 */
export type NpcId = "custodian" | "widow" | "elder" | "hunter" | "child" | "innkeeper" | "carver" | "warden" | "shrine_keeper";
type Key = keyof GameFacts & string;
type C = Condition<GameFacts>;

export type Effect =
  | { set: Key; value: boolean | number | string }
  | { add: Key; by: number }
  | { clue: ClueId };

export interface Choice {
  text: string;
  when?: C;
  then?: Effect[];
  /** Next node; null ends the conversation. */
  goto: string | null;
}

export interface Line {
  who: NpcId | "traveller";
  text: string;
  /** Variants: the first whose condition holds replaces `text` (mood, trust, story state). */
  alt?: { when: C; text: string }[];
}

export interface DialogueNode {
  lines: Line[];
  then?: Effect[];
  choices: Choice[];
  /** Evidence presentation (systems §7.3): clue → node; anything else → `default`. */
  present?: {
    clues: Partial<Record<ClueId, string>>;
    default: string;
    when?: C;
  };
}

export interface NpcDef {
  /** Zone this NPC belongs to; only placed when that zone loads. */
  zone: string;
  role: string;
  /** Where they stand: first matching rule wins (fact-driven behaviour, systems §9). */
  places: { when?: C; at: [x: number, z: number, facing: number] }[];
  colors: { skin: number; cloth: number };
  scale?: number;
  /** First matching entry picks the opening node. */
  entry: { when?: C; node: string }[];
  nodes: Record<string, DialogueNode>;
  barks: { when?: C; text: string }[];
}

const is = (fact: Key, value: boolean | number | string = true): C => ({
  fact,
  op: "==",
  value,
});
const atLeast = (fact: Key, value: number): C => ({ fact, op: ">=", value });
/** After ending A or C the village gathers at the burial ground (consequence state). */
const mourning: C = {
  any: [
    { fact: "ending", op: "==", value: "break" },
    { fact: "ending", op: "==", value: "funeral" },
  ],
};
const bye: Choice = { text: "Goodbye.", goto: null };
const back = (goto: string): Choice => ({ text: "Something else…", goto });
const below = (fact: Key, value: number): C => ({
  fact,
  op: "<=",
  value: value - 1,
});

export const npcs: Record<NpcId, NpcDef> = {
  custodian: {
    zone: "village",
    role: "The custodian",
    places: [
      { when: mourning, at: [-13, -24.8, Math.PI] },
      { when: is("conclusion.memories_to_water"), at: [-14, -24.5, Math.PI] }, // grieving at the burial ground
      { at: [-8.6, -16.2, -Math.PI / 2] }, // in the hall
    ],
    colors: { skin: 0xd2c2a4, cloth: 0x3e3a46 },
    entry: [
      { when: is("npc.custodian_support"), node: "after" },
      { when: is("clue.custodian_confession"), node: "confessed" },
      { node: "greet" },
    ],
    nodes: {
      greet: {
        lines: [
          {
            who: "custodian",
            text: "Few travellers come in winter. The road is hard on them.",
            alt: [
              {
                when: is("npc.custodian_accused"),
                text: "You. Say what you came to say.",
              },
              {
                when: is("clue.custodian_denies"),
                text: "Back again. The hall is warmer than the road, I suppose.",
              },
            ],
          },
        ],
        choices: [
          { text: "What do you do here?", goto: "role" },
          { text: "Has anyone been beneath the mound?", goto: "deny" },
          { text: "The village feels… quiet.", goto: "quiet" },
          {
            text: "[Present evidence]",
            when: is("clue.custodian_denies"),
            goto: "present",
          },
          bye,
        ],
      },
      role: {
        lines: [
          {
            who: "custodian",
            text: "I keep the burial ground. The dead are my charge.",
          },
          {
            who: "custodian",
            text: "Someone must sweep the snow from their stones. No one else remembers to.",
          },
        ],
        choices: [
          { text: "No one else remembers?", goto: "remembers" },
          back("greet"),
          bye,
        ],
      },
      remembers: {
        lines: [
          {
            who: "custodian",
            text: "…A figure of speech. People are busy. Winter is long.",
          },
        ],
        choices: [back("greet"), bye],
      },
      quiet: {
        lines: [
          {
            who: "custodian",
            text: "Winter does that. People keep to their fires.",
          },
          {
            who: "custodian",
            text: "Quiet is not the worst thing a village can be.",
          },
        ],
        choices: [
          { text: "What is the worst thing?", goto: "worst" },
          back("greet"),
          bye,
        ],
      },
      worst: {
        lines: [
          {
            who: "custodian",
            text: "Loud with grief. Every night. Every house.",
          },
          {
            who: "custodian",
            text: "…Drink something warm before you go out again.",
          },
        ],
        choices: [back("greet"), bye],
      },
      deny: {
        lines: [
          {
            who: "custodian",
            text: "No one goes down there. Not in many years. Not even me.",
          },
        ],
        then: [{ clue: "custodian_denies" }],
        choices: [back("greet"), bye],
      },
      present: {
        lines: [
          {
            who: "traveller",
            text: "You said no one goes below. What about this?",
          },
        ],
        present: {
          clues: { mud_robes: "caught", ritual_records: "caught" },
          default: "shrug",
        },
        choices: [],
      },
      shrug: {
        lines: [
          {
            who: "custodian",
            text: "I don't see what that has to do with me.",
          },
        ],
        choices: [back("greet"), bye],
      },
      caught: {
        lines: [
          { who: "custodian", text: "…You have been in my hall." },
          { who: "custodian", text: "Yes. I go below. I have my reasons." },
        ],
        choices: [
          { text: "Tell me what happened.", goto: "account" },
          {
            text: "You did this to them.",
            then: [
              { set: "npc.custodian_accused", value: true },
              { add: "trust.custodian", by: -2 },
            ],
            goto: "accused",
          },
        ],
      },
      accused: {
        lines: [
          {
            who: "custodian",
            text: "You know nothing of what this village carried. Leave me.",
          },
        ],
        choices: [bye],
      },
      account: {
        lines: [
          {
            who: "custodian",
            text: "The ice broke under the procession. The grief was more than the village could bear.",
          },
          {
            who: "custodian",
            text: "I found an old rite below. I only meant to ease it. It has not stopped.",
          },
        ],
        then: [
          { clue: "custodian_confession" },
          { add: "trust.custodian", by: 1 },
        ],
        choices: [
          {
            text: "They could still be mourned properly.",
            when: is("conclusion.never_given_rites"),
            goto: "support",
          },
          { text: "You carried that alone?", goto: "alone" },
          bye,
        ],
      },
      alone: {
        lines: [
          {
            who: "custodian",
            text: "Who else was there to carry it? They had forgotten they were carrying anything.",
          },
        ],
        then: [{ add: "trust.custodian", by: 1 }],
        choices: [
          {
            text: "They could still be mourned properly.",
            when: is("conclusion.never_given_rites"),
            goto: "support",
          },
          bye,
        ],
      },
      confessed: {
        lines: [
          {
            who: "custodian",
            text: "You again. I have told you what I did.",
            alt: [
              {
                when: atLeast("trust.custodian", 2),
                text: "You came back. …I am glad someone knows.",
              },
            ],
          },
        ],
        choices: [
          {
            text: "They could still be mourned properly.",
            when: {
              all: [
                is("conclusion.never_given_rites"),
                { not: is("npc.custodian_accused") },
              ],
            },
            goto: "support",
          },
          { text: "Tell me again what happened.", goto: "account" },
          bye,
        ],
      },
      support: {
        lines: [
          {
            who: "custodian",
            text: "If their names could be found… I would lead the rites myself.",
          },
        ],
        then: [{ set: "npc.custodian_support", value: true }],
        choices: [bye],
      },
      after: {
        lines: [
          {
            who: "custodian",
            text: "Find their names. I will be at the burial ground.",
          },
        ],
        choices: [bye],
      },
    },
    barks: [
      {
        when: is("conclusion.memories_to_water"),
        text: "I only wanted the pain to stop.",
      },
      { when: is("npc.custodian_accused"), text: "Still here, traveller?" },
      { text: "The snow covers everything, in the end." },
      { text: "Mind the stones. They are older than they look." },
    ],
  },

  widow: {
    zone: "village",
    role: "The widow",
    places: [
      { when: mourning, at: [-11.4, -24.4, Math.PI] },
      { at: [11.2, 10.4, Math.PI * 0.75] },
    ],
    colors: { skin: 0xd9c8ae, cloth: 0x5d4b42 },
    entry: [{ node: "greet" }],
    nodes: {
      greet: {
        lines: [
          {
            who: "widow",
            text: "Come in from the cold. There is tea.",
            alt: [
              {
                when: is("told.widow"),
                text: "You came back. I set a third cup today. I do not know why.",
              },
              {
                when: atLeast("trust.widow", 1),
                text: "Sit, sit. The kettle has only just boiled.",
              },
            ],
          },
        ],
        choices: [
          { text: "Do you live alone?", goto: "alone" },
          { text: "What kind of tea?", goto: "tea" },
          {
            text: "[Present evidence]",
            when: is("clue.widow_alone"),
            goto: "present",
          },
          {
            text: "Someone lived here with you.",
            when: {
              all: [
                is("conclusion.someone_missing"),
                { not: is("told.widow") },
              ],
            },
            goto: "told",
          },
          bye,
        ],
      },
      tea: {
        lines: [
          {
            who: "widow",
            text: "Pine needles and a little honey. It tastes of the forest in spring.",
          },
          {
            who: "widow",
            text: "Someone taught me to make it. A long time ago.",
          },
        ],
        choices: [
          { text: "Who taught you?", goto: "taught" },
          back("greet"),
          bye,
        ],
      },
      taught: {
        lines: [
          {
            who: "widow",
            text: "My mother, I suppose. Who else would it have been?",
          },
          { who: "widow", text: "…It is strange. I cannot picture her hands." },
        ],
        choices: [back("greet"), bye],
      },
      alone: {
        lines: [
          { who: "widow", text: "Always have. I never married." },
          { who: "widow", text: "I set two cups. Habit, I suppose." },
        ],
        then: [{ clue: "widow_alone" }],
        choices: [
          { text: "A habit from what?", goto: "habit" },
          back("greet"),
          bye,
        ],
      },
      habit: {
        lines: [
          { who: "widow", text: "From… now that is a good question." },
          { who: "widow", text: "Drink your tea before it goes cold." },
        ],
        choices: [back("greet"), bye],
      },
      present: {
        lines: [{ who: "traveller", text: "Then who is this?" }],
        present: {
          clues: {
            portrait: "forgetting",
            two_cups: "forgetting",
            letter: "forgetting",
          },
          default: "puzzled",
        },
        choices: [],
      },
      puzzled: {
        lines: [{ who: "widow", text: "I'm sorry, I don't follow." }],
        choices: [back("greet"), bye],
      },
      forgetting: {
        lines: [
          {
            who: "widow",
            text: "Someone stood beside me there. I should know who.",
          },
          { who: "widow", text: "Why can I not remember?" },
        ],
        then: [{ clue: "widow_forgetting" }, { add: "trust.widow", by: 1 }],
        choices: [
          {
            text: "I'll find out who it was.",
            then: [{ add: "trust.widow", by: 1 }],
            goto: "promise",
          },
          { text: "Maybe it is better not to know.", goto: "better" },
          back("greet"),
        ],
      },
      promise: {
        lines: [{ who: "widow", text: "Would you? …Yes. Please." }],
        choices: [back("greet"), bye],
      },
      better: {
        lines: [
          {
            who: "widow",
            text: "Better for whom? There is a hole in this house the shape of a person.",
          },
        ],
        choices: [back("greet"), bye],
      },
      told: {
        lines: [
          {
            who: "widow",
            text: "Then I will keep setting the cup. Until I remember.",
          },
        ],
        then: [
          { set: "told.widow", value: true },
          { add: "trust.widow", by: 1 },
        ],
        choices: [bye],
      },
    },
    barks: [
      { text: "Two cups. Always two." },
      { text: "Come in, if you are cold." },
      { when: is("told.widow"), text: "I keep almost remembering." },
    ],
  },

  elder: {
    zone: "village",
    role: "The elder",
    places: [
      { when: mourning, at: [-12.4, -23.4, Math.PI * 0.9] },
      { at: [3.5, 23.8, Math.PI] },
    ],
    colors: { skin: 0xcdbca0, cloth: 0x4a5640 },
    entry: [{ node: "greet" }],
    nodes: {
      greet: {
        lines: [
          {
            who: "elder",
            text: "Our lineage is carved on that wall. Every name of it.",
            alt: [
              {
                when: is("told.elder"),
                text: "Every name of it, I used to say. I have stopped saying it.",
              },
            ],
          },
        ],
        then: [{ clue: "elder_lineage" }],
        choices: [
          { text: "Who carved them?", goto: "carver" },
          { text: "[Present evidence]", goto: "present" },
          {
            text: "The village gave its memories to the water.",
            when: {
              all: [
                is("conclusion.memories_to_water"),
                { not: is("told.elder") },
              ],
            },
            goto: "told",
          },
          bye,
        ],
      },
      carver: {
        lines: [
          { who: "elder", text: "I did. My hands were steadier then." },
          {
            who: "elder",
            text: "A name cut in stone outlasts the one who wore it. That is the point of it.",
          },
        ],
        choices: [
          { text: "And if the stone is wrong?", goto: "wrong" },
          back("greet"),
          bye,
        ],
      },
      wrong: {
        lines: [
          {
            who: "elder",
            text: "Stone is never wrong. People are.",
            alt: [
              {
                when: is("clue.lineage_gaps"),
                text: "Stone is never… Hm. Go on. You have seen something.",
              },
            ],
          },
        ],
        choices: [back("greet"), bye],
      },
      present: {
        lines: [{ who: "traveller", text: "Look at this." }],
        present: {
          clues: { lineage_gaps: "gaps", blank_marker: "gaps" },
          default: "dismiss",
        },
        choices: [],
      },
      dismiss: {
        lines: [{ who: "elder", text: "That means nothing to me." }],
        choices: [back("greet"), bye],
      },
      gaps: {
        lines: [
          {
            who: "elder",
            text: "There should be names there. I carved them myself.",
          },
          { who: "elder", text: "And I cannot say whose they were." },
        ],
        then: [{ clue: "elder_forgetting" }, { add: "trust.elder", by: 1 }],
        choices: [back("greet"), bye],
      },
      told: {
        lines: [
          {
            who: "elder",
            text: "Then we owe the dead what they were never given.",
          },
        ],
        then: [{ set: "told.elder", value: true }],
        choices: [
          {
            text: "Would you stand with them?",
            when: atLeast("trust.elder", 1),
            goto: "support",
          },
          {
            text: "Would you stand with them?",
            when: below("trust.elder", 1),
            goto: "unsure",
          },
          bye,
        ],
      },
      unsure: {
        lines: [
          {
            who: "elder",
            text: "You ask much of an old man, stranger. Show me the gaps are real first.",
          },
        ],
        choices: [bye],
      },
      support: {
        lines: [
          {
            who: "elder",
            text: "Find their names, and I will lead the village to the stones.",
          },
        ],
        then: [{ set: "npc.elder_support", value: true }],
        choices: [bye],
      },
    },
    barks: [
      { text: "Every name. Every one of them." },
      { text: "The wall remembers what we cannot." },
    ],
  },

  hunter: {
    zone: "village",
    role: "The hunter",
    places: [
      { when: mourning, at: [-9.8, -24, Math.PI * 1.1] },
      { at: [31.2, 21.6, Math.PI * 0.6] },
    ],
    colors: { skin: 0xc9b393, cloth: 0x5a4a32 },
    entry: [{ node: "greet" }],
    nodes: {
      greet: {
        lines: [
          {
            who: "hunter",
            text: "Mind the traps.",
            alt: [
              {
                when: is("npc.hunter_path_shown"),
                text: "Did you go down? …Don\u2019t tell me. Just mind yourself.",
              },
              {
                when: atLeast("trust.hunter", 1),
                text: "You again. Good. Fewer people walk out here than should.",
              },
            ],
          },
        ],
        choices: [
          { text: "Anything strange out here?", goto: "foxes" },
          { text: "How long have you hunted these woods?", goto: "woods" },
          {
            text: "[Present evidence]",
            when: is("clue.hunter_foxes"),
            goto: "present",
          },
          {
            text: "Is there another way beneath the mound?",
            when: {
              all: [
                atLeast("trust.hunter", 1),
                { not: is("npc.hunter_path_shown") },
              ],
            },
            goto: "path",
          },
          bye,
        ],
      },
      woods: {
        lines: [
          {
            who: "hunter",
            text: "All my life. I know every deer path and every frozen stream.",
          },
          { who: "hunter", text: "Lately the woods know things I don\u2019t." },
        ],
        choices: [back("greet"), bye],
      },
      foxes: {
        lines: [
          { who: "hunter", text: "Foxes take my catches. Nothing else." },
        ],
        then: [{ clue: "hunter_foxes" }],
        choices: [back("greet"), bye],
      },
      present: {
        lines: [{ who: "traveller", text: "Foxes did this?" }],
        present: {
          clues: { shredded_nets: "pale", hunter_traps: "pale" },
          default: "shrug",
        },
        choices: [],
      },
      shrug: {
        lines: [{ who: "hunter", text: "What of it?" }],
        choices: [back("greet"), bye],
      },
      pale: {
        lines: [
          { who: "hunter", text: "Not foxes. Pale things, out of the lake." },
          { who: "hunter", text: "They keep away from light. Mostly." },
        ],
        then: [{ clue: "hunter_pale" }, { add: "trust.hunter", by: 1 }],
        choices: [
          { text: "Why lie about it?", goto: "why" },
          { text: "How do I fight them?", goto: "fight" },
          back("greet"),
        ],
      },
      why: {
        lines: [
          {
            who: "hunter",
            text: "Say it out loud and people look at you like you\u2019re the strange one.",
          },
        ],
        choices: [back("greet"), bye],
      },
      fight: {
        lines: [
          {
            who: "hunter",
            text: "You don\u2019t, if you can help it. They have no eyes. They hunt by sound.",
          },
          {
            who: "hunter",
            text: "Walk soft and they may never know you passed.",
          },
        ],
        choices: [back("greet"), bye],
      },
      path: {
        lines: [
          {
            who: "hunter",
            text: "There is an old way in, behind the stones. I will open it. Keep it quiet.",
          },
        ],
        then: [{ set: "npc.hunter_path_shown", value: true }],
        choices: [bye],
      },
    },
    barks: [
      { text: "Quiet. Something moved on the ice." },
      { text: "Snow\u2019s too soft for tracking today." },
      { when: is("npc.hunter_path_shown"), text: "Go carefully down there." },
    ],
  },

  child: {
    zone: "village",
    role: "The child",
    places: [
      { when: mourning, at: [-10.8, -23, Math.PI] },
      { at: [4.2, 1.6, -Math.PI / 4] },
    ],
    colors: { skin: 0xe0cfb4, cloth: 0x7a5a5a },
    scale: 0.68,
    entry: [{ node: "greet" }],
    nodes: {
      greet: {
        lines: [
          {
            who: "child",
            text: "Nobody lives in the empty house.",
            alt: [
              {
                when: is("clue.child_nobody"),
                text: "You came back! Do you want to see my carvings again?",
              },
            ],
          },
        ],
        choices: [
          { text: "Who is nobody?", goto: "nobody" },
          { text: "What are you playing?", goto: "game" },
          { text: "Do you see them too? See who?", goto: "see" },
          bye,
        ],
      },
      game: {
        lines: [
          {
            who: "child",
            text: "Counting. There are more footprints in the snow than people in the village.",
          },
          { who: "child", text: "I count them every morning." },
        ],
        choices: [back("greet"), bye],
      },
      see: {
        lines: [
          {
            who: "child",
            text: "The ones by the lake. They walk in a line, very slow.",
          },
          { who: "child", text: "Grown-ups never look." },
        ],
        choices: [back("greet"), bye],
      },
      nobody: {
        lines: [
          {
            who: "child",
            text: "Nobody. I carved them, so I would not forget.",
          },
        ],
        then: [{ clue: "child_nobody" }, { add: "trust.child", by: 1 }],
        choices: [
          {
            text: "That was clever of you.",
            then: [{ add: "trust.child", by: 1 }],
            goto: "proud",
          },
          back("greet"),
        ],
      },
      proud: {
        lines: [
          {
            who: "child",
            text: "Everyone else forgets. I won\u2019t. I promised.",
          },
        ],
        choices: [back("greet"), bye],
      },
    },
    barks: [
      { text: "Do you see them too?" },
      { text: "One, two, three… more footprints again." },
    ],
  },

  // --- Mission 2: Kethven (docs/MISSION2_DESIGN.md) --------------------------
  innkeeper: {
    zone: "kethven",
    role: "The innkeeper",
    places: [{ at: [-12.0, 7.6, -2.3] }],
    colors: { skin: 0xd6c3a6, cloth: 0x6d4c3d },
    entry: [
      { when: is("m2.told.innkeeper"), node: "after" },
      { node: "greet" },
    ],
    nodes: {
      greet: {
        lines: [
          {
            who: "innkeeper",
            text: "Sit by the fire, traveller. There is room.",
            alt: [
              {
                when: is("clue.innkeeper_waits"),
                text: "Back again. Sit. The kettle is still warm.",
              },
            ],
          },
        ],
        choices: [
          { text: "Who is the second place for?", goto: "kept" },
          { text: "Has anyone gone missing?", goto: "gone" },
          {
            text: "I know what happened to him.",
            when: {
              all: [
                is("conclusion.carter_dead"),
                { not: is("m2.told.innkeeper") },
              ],
            },
            goto: "truth",
          },
          bye,
        ],
      },
      kept: {
        lines: [
          {
            who: "innkeeper",
            text: "That is my husband's place. He took the sledge north before the storm and never came back.",
          },
          {
            who: "innkeeper",
            text: "I keep his cup and his lamp. He will be cold when he comes in.",
          },
        ],
        then: [{ clue: "innkeeper_waits" }],
        choices: [
          { text: "What was he carrying?", goto: "cargo" },
          back("greet"),
          bye,
        ],
      },
      cargo: {
        lines: [
          {
            who: "innkeeper",
            text: "Grave-stones for Morhal, cut by the old carver. He would not wait for the thaw.",
          },
        ],
        choices: [back("greet"), bye],
      },
      gone: {
        lines: [
          {
            who: "innkeeper",
            text: "Three weeks now. The warden came back alone, and will not meet my eye.",
          },
          {
            who: "innkeeper",
            text: "Ask at the gatehouse, if he will speak to you.",
          },
        ],
        choices: [back("greet"), bye],
      },
      truth: {
        lines: [
          {
            who: "traveller",
            text: "He went out onto the bridge in the storm. He did not come back.",
          },
          {
            who: "innkeeper",
            text: "Then I can stop listening for the door.",
          },
        ],
        then: [
          { set: "m2.told.innkeeper", value: true },
          { add: "trust.innkeeper", by: 1 },
        ],
        choices: [bye],
      },
      after: {
        lines: [
          {
            who: "innkeeper",
            text: "I heard the door and it was only the wind.",
          },
        ],
        choices: [
          { text: "He is remembered here.", goto: "remembered" },
          bye,
        ],
      },
      remembered: {
        lines: [
          {
            who: "innkeeper",
            text: "He is. That is all I have left to give him.",
          },
        ],
        then: [{ add: "trust.innkeeper", by: 1 }],
        choices: [back("after"), bye],
      },
    },
    barks: [
      { when: is("m2.told.innkeeper"), text: "One cup tonight. I am trying." },
      { text: "The lamp stays lit for him." },
      { text: "Mind the step, traveller." },
    ],
  },

  carver: {
    zone: "kethven",
    role: "The carver",
    places: [{ at: [12.2, 7.6, 1.0] }],
    colors: { skin: 0xcbb79a, cloth: 0x55524a },
    entry: [
      { when: is("npc.carver_support"), node: "after" },
      { when: is("npc.carver_admitted"), node: "admitted" },
      { node: "greet" },
    ],
    nodes: {
      greet: {
        lines: [
          {
            who: "carver",
            text: "Mind the dust. Stone remembers what hands forget.",
          },
        ],
        choices: [
          { text: "What are you carving?", goto: "work" },
          {
            text: "[Present evidence]",
            when: is("clue.carver_keeps"),
            goto: "present",
          },
          {
            text: "The carter's name is on every stone.",
            when: is("clue.account_stone"),
            goto: "work",
          },
          bye,
        ],
      },
      work: {
        lines: [
          {
            who: "carver",
            text: "The carter's name. It goes on the bridge, the gate, the shrine, the great stone.",
          },
          {
            who: "carver",
            text: "Not finished. Finished is given away.",
          },
        ],
        then: [{ clue: "carver_keeps" }],
        choices: [
          { text: "Given away to what?", goto: "given" },
          back("greet"),
          bye,
        ],
      },
      given: {
        lines: [
          {
            who: "carver",
            text: "To the road. To the cold. To the not-knowing.",
          },
          {
            who: "carver",
            text: "I mean to keep the whole account, while there is stone to hold it.",
          },
        ],
        choices: [back("greet"), bye],
      },
      present: {
        lines: [{ who: "traveller", text: "Look at this." }],
        present: {
          clues: {
            account_stone: "caught",
            unfinished_marker: "caught",
            carver_ledger: "caught",
            bridge_name: "caught",
          },
          default: "dismiss",
        },
        choices: [],
      },
      dismiss: {
        lines: [{ who: "carver", text: "I carve what I am paid for." }],
        choices: [back("greet"), bye],
      },
      caught: {
        lines: [
          { who: "carver", text: "You have been in my lodge." },
          {
            who: "carver",
            text: "Yes. I keep him whole. If the name is in every stone, the road cannot take him.",
          },
        ],
        then: [{ set: "npc.carver_admitted", value: true }],
        choices: [
          {
            text: "He could be named once, and let go.",
            when: is("conclusion.name_unfinished"),
            goto: "support",
          },
          back("greet"),
          bye,
        ],
      },
      admitted: {
        lines: [
          {
            who: "carver",
            text: "I have said it. Do not ask me to unsay it.",
          },
        ],
        choices: [
          {
            text: "He could be named once, and let go.",
            when: is("conclusion.name_unfinished"),
            goto: "support",
          },
          { text: "Why keep cutting?", goto: "work" },
          bye,
        ],
      },
      support: {
        lines: [
          {
            who: "carver",
            text: "Finish the road-stone, then. Say his name and let the road keep it.",
          },
          {
            who: "carver",
            text: "I will not stand in the way.",
          },
        ],
        then: [{ set: "npc.carver_support", value: true }],
        choices: [bye],
      },
      after: {
        lines: [
          {
            who: "carver",
            text: "The name is yours to finish. I am too tired to hold it.",
          },
        ],
        choices: [bye],
      },
    },
    barks: [
      { when: is("npc.carver_admitted"), text: "Whole account. Nothing given away." },
      { text: "Stone remembers." },
      { text: "Do not touch the bench." },
    ],
  },

  warden: {
    zone: "kethven",
    role: "The warden",
    places: [{ at: [10.6, -23.1, 1.2] }],
    colors: { skin: 0xc8b596, cloth: 0x3f4a52 },
    entry: [
      { when: is("clue.warden_confession"), node: "confessed" },
      { node: "greet" },
    ],
    nodes: {
      greet: {
        lines: [
          {
            who: "warden",
            text: "The gate is shut for the night. State your business.",
            alt: [
              {
                when: is("clue.warden_account"),
                text: "You again. I have told you what I know.",
              },
            ],
          },
        ],
        choices: [
          { text: "What happened on the bridge?", goto: "account" },
          {
            text: "[Present evidence]",
            when: is("clue.warden_account"),
            goto: "present",
          },
          { text: "Who keeps the gate log?", goto: "log" },
          bye,
        ],
      },
      log: {
        lines: [
          {
            who: "warden",
            text: "I do. Comings, goings, weather. Nothing worth reading.",
          },
        ],
        choices: [back("greet"), bye],
      },
      account: {
        lines: [
          {
            who: "warden",
            text: "The carter went north alone to check the bridge. The storm took him.",
          },
          {
            who: "warden",
            text: "I found the sledge gone, and came back to shut the gate.",
          },
        ],
        then: [{ clue: "warden_account" }],
        choices: [back("greet"), bye],
      },
      present: {
        lines: [{ who: "traveller", text: "You said he went alone." }],
        present: {
          clues: {
            sledge_wreck: "caught",
            bridge_name: "caught",
            gate_log: "caught",
            echo_bridge: "caught",
          },
          default: "shrug",
        },
        choices: [],
      },
      shrug: {
        lines: [{ who: "warden", text: "That proves nothing about me." }],
        choices: [back("greet"), bye],
      },
      caught: {
        lines: [
          {
            who: "warden",
            text: "…I was on the bridge. The parapet gave way under us.",
          },
          {
            who: "warden",
            text: "He shoved me clear. I could not get back to him before the ice took the sledge.",
          },
        ],
        then: [{ clue: "warden_confession" }, { add: "trust.warden", by: 1 }],
        choices: [
          { text: "You came back alone and wrote nothing.", goto: "carver" },
          back("greet"),
          bye,
        ],
      },
      carver: {
        lines: [
          {
            who: "warden",
            text: "The carver asked me to say he went alone. He said a finished name would kill him twice.",
          },
        ],
        choices: [back("greet"), bye],
      },
      confessed: {
        lines: [
          {
            who: "warden",
            text: "The gate is shut. What do you want?",
            alt: [
              {
                when: atLeast("trust.warden", 1),
                text: "I have been sleeping better. That is not your doing. Or it is.",
              },
            ],
          },
        ],
        choices: [{ text: "Why did you hide it?", goto: "why" }, bye],
      },
      why: {
        lines: [
          {
            who: "warden",
            text: "I thought if no one said it, he would not be gone.",
          },
          {
            who: "warden",
            text: "If you see the innkeeper… tell her I am sorry.",
          },
        ],
        choices: [bye],
      },
    },
    barks: [
      { when: is("clue.warden_confession"), text: "The bridge is not safe. Stay off it." },
      { text: "Gate's shut. No one goes north tonight." },
      { text: "The log is mine to keep." },
    ],
  },

  shrine_keeper: {
    zone: "kethven",
    role: "The shrine-keeper",
    places: [{ at: [10.4, -9.0, 0.9] }],
    colors: { skin: 0xd8c7ad, cloth: 0x4f5a63 },
    entry: [
      { when: is("npc.shrine_keeper_support"), node: "support_done" },
      { node: "greet" },
    ],
    nodes: {
      greet: {
        lines: [
          {
            who: "shrine_keeper",
            text: "You are looking at the road-stones. They are all that is left of most of us here.",
          },
        ],
        choices: [
          { text: "What is the road-stone rite?", goto: "custom" },
          { text: "This one is blank.", goto: "blank" },
          { text: "The four turning stones are out of order.", goto: "stones" },
          {
            text: "Will you lead the rite for the carter?",
            when: is("conclusion.roadstone_rite"),
            goto: "support",
          },
          bye,
        ],
      },
      custom: {
        lines: [
          {
            who: "shrine_keeper",
            text: "Cut the name in stone. Carry it to the road. Name it before the hamlet. Let it go.",
          },
          {
            who: "shrine_keeper",
            text: "In that order. The turning stones will not turn for a rite out of order.",
          },
        ],
        then: [{ clue: "shrine_custom" }, { add: "trust.shrine_keeper", by: 1 }],
        choices: [back("greet"), bye],
      },
      blank: {
        lines: [
          {
            who: "shrine_keeper",
            text: "That was the carter's stone. The carver shaved it bare and will not cut it again.",
          },
          {
            who: "shrine_keeper",
            text: "He says a finished stone gives the dead away.",
          },
        ],
        choices: [back("greet"), bye],
      },
      stones: {
        lines: [
          {
            who: "shrine_keeper",
            text: "They were turned wrong the day the carver brought the name home. I have not had the heart to right them alone.",
          },
        ],
        choices: [back("greet"), bye],
      },
      support: {
        lines: [
          {
            who: "shrine_keeper",
            text: "If the four stones are set to the rite, I will say the words for him.",
          },
          {
            who: "shrine_keeper",
            text: "He should be let go.",
          },
        ],
        then: [{ set: "npc.shrine_keeper_support", value: true }],
        choices: [bye],
      },
      support_done: {
        lines: [
          {
            who: "shrine_keeper",
            text: "Turn the stones to the rite, and I will finish the name with you.",
          },
        ],
        choices: [bye],
      },
    },
    barks: [
      { when: is("npc.shrine_keeper_support"), text: "Set the stones to the rite." },
      { text: "The road keeps what we give it." },
      { text: "Mind the paving; it is older than the hamlet." },
    ],
  },
};
