# Game Design Document — Aethra: The Forgotten Gods

**Version:** 0.2 (updated after review, 2026-12-26)
**Canon source:** Lore Bible v0.1. Fiction beyond it is tracked in [`LORE_PROPOSALS.md`](LORE_PROPOSALS.md) (IDs like `L-41`).

| Tag | Meaning |
|---|---|
| **[CANON]** | Lore Bible v0.1 |
| **[APPROVED]** | You approved it (design or Mission 1 lore). Approved lore is not yet in the Lore Bible. |
| **[PROPOSAL]** | Lore suggestion awaiting approval |
| **[RECOMMENDED]** | Design or technical suggestion awaiting approval |
| **[OPEN]** | Undecided |

---

## 1. Vision

**[APPROVED]** An **exploration-first** game. It is **not** a narrative game with 3D backdrops.

The player spends most of their time **moving through places, looking closely, inspecting objects, finding clues, solving environmental puzzles and understanding Aethra's history**. Story is never the main activity. It is what the player **pieces together** from what they find.

The scope is **one small, polished, atmospheric environment** with dense, meaningful interactions. A large world with shallow interactions is explicitly not the goal.

### Pillars

1. **Exploration is the core verb.** Every space is hand-made and rewards attention. Nothing important is marked on a map.
2. **The world is the main character.** **[APPROVED]** An ordinary traveller explores. No chosen one, no destiny, no duty to save the world. Aethra's places, history and people are the focus.
3. **Truth is assembled, not delivered.** Fragments become meaning only when the player connects them.
4. **Discoveries have consequences.** What the player finds, and whom they tell, decides how the village's story ends.
5. **Power is partial and costly.** Resonance (via the relic) shows fragments, never answers, and strains the senses.
6. **Small and dense.** Polish and atmosphere over size.

### Time budget (target for the first mission) **[RECOMMENDED]**

| Activity | Share of play time |
|---|---|
| Exploring, inspecting, finding things | **~50%** |
| Environmental puzzles | ~15–20% |
| Reading documents, inscriptions, Echoes | ~15% |
| Conversation | **≤ 10–15%** |
| Combat | ~5% (0% in Story mode if avoided) |

Conversation is deliberately capped. If playtests show players spending more time in dialogue than in the world, dialogue gets cut, not the world.

**Tone:** quiet unease within beauty. Warm hearths, snow light, carved timber, a still lake, all undercut by specific wrongness: a name chiselled away, a face painted over, a house no one admits is lived in.

## 2. Genre

**[APPROVED]** A third-person **exploration and investigation adventure** with environmental puzzles and light combat.

## 3. Target platform

**[APPROVED]** Desktop web browser, keyboard and mouse. React + three.js.
**Reference machine:** **[OPEN]**, pending confirmation of your Mac's model. Budgets meanwhile target Intel Mac integrated graphics. See `PERFORMANCE_STRATEGY.md`.

## 4. Audience

**[ASSUMPTION]** Adults and older teens who enjoy exploration, mysteries and atmosphere more than mechanical mastery. **[APPROVED]** Mature but not graphic, with a **content note on the title screen** (death, grief, loss of memory).

## 5. Core gameplay loop

```
   ┌──────── Explore a place ◀─────────────────────────────┐
   │   (paths, interiors, hidden corners, vantage points)  │
   ▼                                                       │
 Notice something wrong or interesting                     │
   ▼                                                       │
 Inspect · read · try a mechanism · use Echo at a site     │
   ▼                                                       │
 Gain a clue (object, document, observation, Echo,         │
 occasionally testimony)                                   │
   ▼                                                       │
 Connect clues → conclusion                                │
   ▼                                                       │
 Conclusion opens: a new place · a puzzle solution ·       │
 a new way to read an old place · an ending path ──────────┘
```

**Key property:** new knowledge sends the player **back into places they have already visited**, to see them differently. Examples: once you know the household marks, the village's doorframes become readable. With the relic, the lake shore holds an Echo.

## 6. Controls **[RECOMMENDED]**

| Action | Default |
|---|---|
| Move / look | WASD / mouse (pointer lock) |
| Walk-run | Shift (hold or toggle) |
| Interact | E |
| Lantern raise | F (see §8.3) |
| Echo (with relic) | Q (hold) |
| Dodge | Space |
| Staff strike / heavy strike | LMB / RMB |
| Journal / evidence board | J / Tab |
| Menu | Esc |

All keys can be remapped.

## 7. Camera

Third-person over-the-shoulder camera with collision. Contextual modes: explore, inspect close-up, conversation framing, wider combat view. Slow, steady movement suits contemplative exploration. A free-look mode while standing still lets the player take in vistas.

## 8. Exploration (core system)

### 8.1 What exploration offers

- **Places with their own story.** Each location tells a small, self-contained story through objects and layout (see §17.3).
- **Inspection.** Turn objects in close-up and *notice* details (marks, wear, inscriptions). Noticing is an action that records a clue.
- **Reading.** Letters, ledgers, grave markers, carvings, sanctuary records, all in-world.
- **Mechanisms.** Doors, sluice gates, levers, rotating stones, movable lantern light.
- **Hidden places.** Found by observation (a draught under a floor, a path behind the hunter's lodge), by knowledge (a household mark that opens a niche), or by Echo (where something used to be).
- **Optional discoveries.** About 10–12 lore finds that deepen Aethra without being required: pre-Sundering carvings, Nymara iconography, Hollow traces, regional customs.
- **Landmarks over markers.** The burial mound, the lake and the hall's smoke guide navigation. No minimap and no quest markers by default; an accessibility toggle offers hints.

### 8.2 Clue feedback

When something is learned, a short line appears ("Noticed: fresh chisel marks"). The journal records **questions** ("Why were these names removed recently?"), not instructions.

### 8.3 Lantern (small exploration mechanic) **[RECOMMENDED]**

The traveller carries a lantern. Raising it close to surfaces reveals shallow carvings by raking light, such as worn-away names on grave markers. It is a physical, non-magical investigation tool that fits an ordinary traveller, and it is cheap to build: one spotlight placed near the surface, plus material detail.

## 9. Investigation

- **Clue types:** Object, Document, Observation, Echo, Testimony (the least common).
- **Evidence board:** combine 2–3 clues into a **conclusion**. Wrong combinations get "these don't connect" with no penalty. Some combinations are authored to be **plausible but wrong**; later clues can overturn them.
- **Contradictions:** a clue can be presented in conversation against a statement. The player distinguishes a **lie** from an honest **lost memory**.
- **Conclusions are what open places, puzzles and endings.** Specific items are not.
- **Multiple routes:** every required conclusion can be reached at least two ways.
- **Hints (optional):** journal questions rephrase to point at the missing *kind* of clue.

## 10. Environmental puzzles

Principle: **puzzles use what exploration taught you.** No disconnected logic minigames.

1. **The household marks** **[RECOMMENDED]**: each family carves a mark on its doorframe and graves. The inner sanctuary door has six stones that must show the marks of the drowned, **in the order they walked in the procession** (the order comes from an Echo at the shore). Marks are found by exploring homes, graves and the forgotten house.
2. **The sluice** **[RECOMMENDED]**: stone channels connect the lake and the sanctuary pools. Opening and closing gates in the right sequence lowers a pool to reveal the lower chamber. It is spatial and mechanical, and teaches how the water connects, which matters for the endings.
3. **Raking-light names** (small, repeated): the lantern reveals erased names on graves. This feeds the naming evidence.

## 11. Combat **[APPROVED]**

- Walking staff: light strike, heavy strike, dodge, stamina. No block, parry or lock-on yet.
- Enemies: the pale lake-dwellers (`L-40`). **[APPROVED]** They are separate from the drowned villagers, altered by the lake or the sanctuary's Resonance, and their **exact origin stays uncertain** (`L-41`). Their attacks are clearly telegraphed by posture, sound and a pale shimmer.
- **One encounter** in the first mission, in the lower chamber. Small lake-dwellers elsewhere are skittish and flee from lantern light (`L-43`).
- **Avoidance is designed in:** they are drawn to sound. Moving slowly (walk, not run) and using lantern light to keep them back lets a careful player slip past.
- **Story mode:** enemies don't pursue, and the encounter can be skipped.
- The traveller is not a warrior: animations are defensive and practical, not flashy.

## 12. NPCs and conversation

- 4–5 villagers plus the custodian. Conversations are **short**. NPCs give perspectives, misremember, lie, or go blank. Investigation, not dialogue, supplies the answers.
- **Forgetting is visible:** villagers can't recall their own held names (**[PROPOSAL]**, `LORE_PROPOSALS.md` §8.4). Their homes contain traces of people they no longer know.
- **Share or withhold** **[APPROVED direction]**: once the player has learned something, they choose whether to tell, whom to tell, and when. This shapes trust, NPC behaviour and every ending's epilogue.
- **Trust:** each NPC's trust changes with what the player tells them and how. Trust gates help, such as the hunter showing the hidden path or the elder supporting the funeral.

## 13. Quest structure

- One main question: *"What happened to this village's dead?"*, with sub-questions that come from discoveries.
- Side threads (the forgotten house, the hunter's missing catches, the held names) each feed clues into the main question.
- Failure is never a game over. Doors may close, NPCs may stop trusting you, and endings change.

## 14. Progression

Knowledge is the progression: conclusions, access, relationships. Mechanical progression is limited to the relic (Echo) and the lantern. No XP, levels or loot.

## 15. Inventory

Clues (journal and board), a short key-items list (relic, lantern, key, name tablets), and at most one healing item. No grid, no crafting.

## 16. Resonance

**Canon constraints:** Resonance is limited, dangerous and costly; not everyone can use it.

- **Source** **[APPROVED]** (`L-50`, `L-51`): a relic in the upper sanctuary reacts to the traveller. **Why stays open.** The game never states or implies that the traveller has natural Resonance ability. Dialogue and text attribute the effect to *the relic*. NPCs speculate in different, unconfirmed directions.
- **Echo** **[APPROVED provisionally]** (`L-52`, `L-53`): at **specific Echo sites** (6–8 in the mission), holding Q reveals a **fragment**: a frozen tableau of translucent figures plus a few seconds of distorted sound. The player walks among the figures and inspects them. **Never a full replay, never a complete explanation.**
  - **[APPROVED]** `L-54`: Echoes are **subjective, incomplete memory impressions, not objective recordings**, and they **can contradict each other**. The player compares them with physical evidence, inscriptions and other characters' accounts. Echoes are never the final word on what happened.
  - **[PROPOSAL]** `L-54a`: they come from the memories the villagers gave to the water (implied, not stated).
  - **[RECOMMENDED]** Frozen tableaux rather than animated replays. They suit "fragments", they are cheaper to build (posed models, not animation), and they invite exploration *inside* the memory.
- **Cost** **[APPROVED with constraint]** (`L-55`): a **Strain** meter.
  - Rising strain: vignette, colour drain, muffled and echoing sound, faint ringing.
  - High strain: brief vertigo (slower movement for a few seconds), whispers, and **temporary cosmetic** effects. Journal text shimmers or becomes briefly unreadable, and an NPC's name flickers in the UI. **Everything returns** as strain fades.
  - Overload: the traveller stumbles to their knees, and Echo can't be used until strain falls.
  - **Hard rule:** strain **never deletes or hides journal information or evidence permanently**, never blocks progress, and never soft-locks the game.
  - Accessibility: distortion intensity slider (down to "minimal").

## 17. Narrative design — Mission 1: "The Village That Forgot"

### 17.1 Setting **[APPROVED]**

A small Nythvale settlement (`L-01`) by a lake, ringed by pine forest. Timber halls on stone foundations, a burial mound with carved standing stones. The village is called **Morhal** **[APPROVED]** (`L-65`). The wider naming system remains a proposal.

### 17.2 What happened **[APPROVED]** (`L-10`–`L-13`)

Last winter the lake ice broke under a funeral procession and villagers drowned. The **burial custodian** (`L-02`), overwhelmed by the village's grief, found records of an old memory rite in the sanctuary beneath the burial ground and led the village in "giving their memories to the water". **They acted out of compassion and are not a villain** (`L-12`). The rite did not stop: names fade, faces disappear from portraits, and the living are beginning to forget each other.

**Stays unexplained** **[APPROVED]** (`L-21`, `L-30`): who built the sanctuary, why the rite exists, the sound beneath the lowest pool, and inscriptions warning against preserving "the complete account". The Hollow is never named as an explanation.

### 17.3 Places and their stories **[RECOMMENDED]** (exploration content)

| Place | What the player can find | Purpose |
|---|---|---|
| **Road waystation** | A letter addressed to a villager no one admits existed | First question |
| **Burial ground and standing stones** | Blank markers, fresh chisel marks, names revealed by lantern, household marks | Core clues; raking-light puzzle |
| **Widow's house** | Two cups, unclaimed boots, a painted-over portrait, a child's carving of "nobody" | Missing-person evidence; household mark |
| **The forgotten house** | A fully furnished home everyone walks past as if it were empty; a whole family drowned | Strongest environmental story; several marks and names |
| **Custodian's hall** | Ritual records copied from the sanctuary, mud-stained robes, sanctuary key, a private journal written with grief | Understanding the custodian's compassion |
| **Elder's longhouse** | Lineage carvings with gaps; held names no one can recall | Scale of the forgetting; held-names hook |
| **Lake shore and ice-fishing huts** | Shredded nets, broken-ice site, Echo site of the procession | Procession order; creature evidence |
| **Village well** | Stone channel heading toward the mound; an odd stillness in the water | How the forgetting spreads (`L-15`) |
| **Hunter's lodge (forest edge)** | Traps, pale shed skin, a hidden path that needs trust or a careful search | Creature evidence; alternative route |
| **Stone circle in the forest** (optional) | Pre-Sundering carving; an inscription that trails off | Hollow trace; lore discovery |
| **Sanctuary: upper burial hall** | Elyndra burial niches, the relic | Echo unlocked |
| **Sanctuary: record niches** | Sealed Nymara-era records, partly legible | How the rite works; the seal |
| **Sanctuary: sluice chamber** | Gates and channels | Mechanical puzzle; water connection |
| **Sanctuary: inner door** | Six mark-stones | Household-marks puzzle |
| **Sanctuary: lower chamber** | Lake-dweller nest | Combat or avoidance |
| **Sanctuary: deepest pool** | The rite's focus, the seal, the sound beneath | Ending actions; Hollow trace |

### 17.4 Endings **[APPROVED]** (`L-60`–`L-64`)

**Principle** **[APPROVED]**: endings are decided by **what the player discovered** and are carried out through **actions in the world**, not by choosing a dialogue line. Each ending needs specific conclusions. What the player shared, and with whom, shapes how each ending plays out.

Required for every ending except Leave: conclusion **"The village gave its memories to the water"** (how the rite works).

| Ending | Extra conclusions needed | Action in the world | Result |
|---|---|---|---|
| **A. Break the rite** **[APPROVED]** | *The seal holds the rite* (record niches + Echo at the deepest pool) | Pull the seal stone from the deepest pool | Every memory returns at once. Raw, collective grief, then the funerals that never happened. |
| **B. Contain the rite** **[APPROVED]** | *The forgetting travels through the water* (well + channels + sluice) | Close the sluice gates in the sequence from the records, cutting the lake off from the pools | The forgetting stops spreading and the living keep each other. The drowned stay forgotten. The sanctuary stays sealed. |
| **C. The Unfinished Funeral** **[APPROVED]** | *The drowned were never given their rites* (custodian's journal + burial-ground evidence), the **names of the drowned** (found by exploring), and the support of the **custodian or the elder** (trust, or a well-made contradiction) | Bring the recovered names to the burial ground. **The villagers** carve them and hold Elyndra's rites, led by the custodian or the elder. | Memories return **gradually, one spoken name at a time**, and grief arrives with a ritual to hold it. Elyndra's Finality is honoured, and Nymara's waters give back what they kept. |
| **D. Leave** **[APPROVED]** | None. **Always available, regardless of discoveries or relationships** | Walk out on the road (with a confirmation) | The forgetting continues, unresolved. A legitimate outcome, not a failure. |

**Why ending C replaces "carry the memories":**
- The **village**, not the traveller, does the healing. The traveller only brings what they found, so the protagonist is never central.
- It is **directly scaled by exploration:** how many of the six names were recovered decides the outcome.
  - 6 names: every drowned person is remembered.
  - 3–5 names: those are remembered; a blank stone is raised "for those we could not name", which is bittersweet.
  - Fewer than 3 names: not enough for the rite; ending C is unavailable.
- It expresses the canon **Nymara vs. Elyndra** tension (memory vs. finality) without declaring either god right.
- It depends on the **share or withhold** system. The custodian joins only if they were treated with understanding rather than publicly accused. The elder joins if trusted with the truth.

**Alternatives considered for the third ending** (for your reference):

| Alternative | Why not recommended |
|---|---|
| The custodian gives themselves to the water to end the rite | Self-sacrifice tips toward self-harm themes, punishes a compassionate character, and is dark for the tone |
| Hand the relic to outside archivists | Brings in an unapproved faction and moves the resolution away from the village |
| Record the names on a new memorial and leave the rite intact | Too close to Contain; weak difference in consequences |

**Epilogue modifiers** (all endings): whom the player told; the custodian's standing (forgiven / steps down / leaves); the forgotten house (mourned / still empty); the lake-dwellers' state (`L-44`); and which optional lore was found (reflected in the traveller's final journal page).

**Persistence:** the chosen ending is saved as facts for future content. The village is visibly changed when revisited after the ending: lit windows, carved names, closed gates, mourning cloth.

## 18. Save / load

Autosave at zone changes, after major discoveries and before ending actions, plus 3 manual slots and export/import. No saving during combat.

## 19. UI / UX

- Minimal HUD. Health and stamina appear only in danger, strain only while Echo is in use.
- Journal tabs: Questions, Clues, People, Places, Discoveries (optional lore).
- Evidence board with cards and threads.
- Visual language: carved wood, pale vellum, silver accents. Restrained and legible.
- Content note on the title screen.

## 20. Audio

Ambience-first: wind in pines, creaking lake ice, hearth fires, dripping in the sanctuary. Sparse music that responds to discovery, unease and danger. Echo sound is reversed and underwater-filtered. No voice acting. Subtitles and visual cues for gameplay-relevant sounds.

## 21. Accessibility

Remappable keys; toggle or hold; sensitivity, invert Y and FOV; camera-shake toggle; Echo distortion intensity slider; text size, high contrast, dyslexia-friendly font; subtitles; Story mode; optional interaction highlights and hints; colour-independent cues; pause anywhere.

## 22. Performance expectations

Fully enjoyable at a stable 30 fps on Low (Intel integrated graphics), and 60 fps on Medium (Iris Xe / M1-class), at capped render resolution. Initial download under about 40 MB. See `PERFORMANCE_STRATEGY.md`.

## 23. Out of scope (first release)

Open world, multiplayer, mobile, voice acting, crafting, skill trees, day/night with schedules, multiple regions, a detailed protagonist backstory **[APPROVED: deferred]**.
