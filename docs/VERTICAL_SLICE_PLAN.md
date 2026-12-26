# Vertical Slice Plan — "The Village That Forgot"

**Version:** 0.2 (updated 2026-12-26)
**Goal:** a **45–60 minute**, exploration-first, polished build of one small environment. It should prove the game is enjoyable to *be in*, that discoveries drive the story, and that the browser can run it on modest laptop hardware (reference model pending confirmation).

Tags follow `GAME_DESIGN_DOCUMENT.md`. Lore IDs (`L-xx`) refer to `LORE_PROPOSALS.md`.

---

## 1. What the slice must prove

| Question | Evidence it's answered |
|---|---|
| Is the place itself enjoyable to explore? | Testers spend about half their time exploring and inspecting, and explore optional areas without being told to |
| Do discoveries drive the story? | Testers can explain what happened, based on what they *found* rather than what they were told |
| Does new knowledge make old places interesting again? | Testers return to visited places voluntarily, with new purpose |
| Do endings feel earned? | Different testers reach different endings because of what they discovered |
| Are puzzles connected to exploration? | Puzzle solutions are described as "I remembered the mark on the door…" |
| Is Echo intriguing but costly? | Testers use it deliberately, not constantly |
| Does it look atmospheric, not generic low-poly? | Unprompted comments on mood and beauty |
| Does it run? | Budgets met on the reference machine (see §5) |

## 2. Scope

### 2.1 Environment (one location, two zones)

**Zone A — The village** (outdoor, about 100 × 100 m playable, bounded by forest and lake)
- About 7 buildings. **Four enterable interiors:** widow's house, the forgotten house, custodian's hall, elder's longhouse. The hunter's lodge is an exterior with a small lean-to.
- Burial ground with about 20 markers and standing stones; waystation; well; lake shore with 2–3 ice-fishing huts; forest path to an optional stone circle.

**Zone B — The sanctuary** (interior, under the burial mound)
- Upper burial hall (relic) → record niches → sluice chamber → inner door (marks puzzle) → lower chamber (combat or avoidance) → deepest pool (ending actions).

Two zones are the minimum: the sanctuary must feel like a different, enclosed space. Splitting it also keeps per-zone performance budgets manageable.

### 2.2 Content counts

| Item | Count |
|---|---|
| Inspectable objects with meaningful detail | ~40 |
| Clues | ~20–25 (about 14 required, the rest supporting or optional) |
| Conclusions (deductions) | ~8 |
| Echo sites | 6–8 |
| Optional lore discoveries | ~10 |
| Documents / inscriptions to read | ~15 short pieces |
| Puzzles | 3 (household marks, sluice, raking-light names) |
| NPCs | 5 (custodian, widow, elder, hunter, child) |
| Conversations | Short; **~1,500–2,500 words of dialogue in total** |
| Enemy type | 1 (pale lake-dweller: small skittish ones + 2–3 hostile large ones) |
| Endings | 4 (Break, Contain, Unfinished Funeral, Leave), with epilogue variants |

### 2.3 Flow (non-linear in the middle)

1. **Arrival** (~3 min): dusk, snow, the road; learn movement through the space itself. Shelter at the waystation; the letter.
2. **The village** (~20–25 min, open): explore freely. Burial ground, homes, lake, well, hunter. Gather clues; make the first conclusions; meet villagers who go blank.
3. **Into the sanctuary** (opened by the conclusion *"the custodian goes beneath the mound"*, or the hidden path via the hunter): the upper hall; the relic reacts (cause left open, `L-51`); Echo becomes available.
4. **Return to the village with new eyes** (~10 min): Echo sites at the shore and in the forgotten house; the household marks become meaningful.
5. **The sanctuary depths** (~10–15 min): record niches, sluice puzzle, household-marks door, lower chamber (fight or sneak).
6. **Deepest pool**: what the player knows decides which ending actions are possible here and in the village (`GAME_DESIGN_DOCUMENT.md` §17.4).
7. **Consequence** (~3–5 min): the changed village and the traveller's closing journal page.

## 3. Systems in the slice

| System | Scope |
|---|---|
| Movement and camera | Walk, run, dodge; explore, inspect, conversation and combat camera modes |
| Interaction | Inspect (with "notice"), read, use, talk, pick up, Echo |
| Lantern | Raking-light reveal |
| Investigation | Clues, evidence board, conclusions, contradictions, hint ladder |
| Journal | Questions, Clues, People, Places, Discoveries |
| Echo and Strain | Frozen tableaux; cosmetic, temporary distortion only (`L-55`) |
| Puzzles | 3 |
| Conversation | Short conversations as typed data; share/withhold; trust |
| NPC behaviour | Placement and state driven by facts; head look-at; reactions |
| Combat | Light, heavy, dodge, stamina; one encounter; avoidable; Story mode |
| Endings | Gated by discoveries; carried out by world actions; persistent village changes |
| Save/load | Autosave, 3 slots, export |
| Settings and accessibility | Controls, audio, quality, distortion slider, text options, Story mode |
| Audio | Ambience zones, footsteps by surface, a few music cues |
| Screens | Title (with content note), loading, pause, credits (asset attributions) |

## 4. Postponed

Block, parry, lock-on, extra weapons; gamepad; day/night and schedules; navmesh; voice acting; cutscene tooling; other Resonance expressions; protagonist backstory, name and appearance details; mobile; localisation; WebGPU; achievements. Hosting choice is deferred (itch.io likely).

## 5. Acceptance criteria

**Experience**
- 5+ playtesters. In ≥ 70% of sessions, about half or more of play time is spent exploring or inspecting (measured from optional local session logs or observation).
- ≥ 70% can explain what happened in their own words.
- At least 3 of the 4 endings are reached across testers without coaching.
- ≥ 4/5 average rating for "the place felt worth exploring" and for "atmosphere".

**Functional**
- Every required conclusion has ≥ 2 routes. No soft-locks. Strain never removes needed information.
- Save/load restores identical narrative state (automated test).
- Every ending is reachable in an automated facts-level test.

**Technical** (reference machine pending confirmation; budgets target Intel Mac integrated graphics meanwhile)
- ≥ 60 fps in the village at the Medium preset (render resolution capped around 1440×900; see the performance doc). ≥ 50 fps worst case in the densest view.
- Initial download ≤ ~40 MB; sanctuary ≤ ~20 MB more.
- No memory growth across 5 zone transitions. GPU memory within budget (8 GB of unified memory is shared with the OS and the browser).
- Works in Chrome, Edge, Firefox and Safari 17+.

## 6. Build order

1. **Greybox** both zones with collider proxies, and walk them for pacing and sightlines *before* any art.
2. Controller and camera tuned in the greybox (exploration feel first).
3. Interaction, inspect, read, lantern, facts store and journal, with placeholder clues.
4. **Exploration playtest in greybox:** is moving through it, looking and noticing enjoyable?
5. Evidence board and conclusions; ending gating at the facts level (testable without art).
6. Sanctuary puzzles in greybox.
7. Echo tableaux and Strain.
8. NPCs and short conversations; share/withhold.
9. Combat encounter and avoidance.
10. Ending actions and village consequence states.
11. Save/load and settings.
12. **Art pass** (atmosphere: lighting, fog, palette, baked light) and audio pass.
13. Performance pass on the reference machine; playtests; iterate.

## 7. Risks

| Risk | Mitigation |
|---|---|
| Exploration feels empty despite small size | Density over size: every building has a reason to enter; greybox playtest at step 4 |
| "Generic low-poly" look | Art direction rules in the asset doc: lighting, fog, palette, hand-placed detail; one kit family; an early art test on one building |
| Ending C (names) too hard to complete | 8+ name sources for 6 names; partial outcome at 3–5 names |
| Too much dialogue creeps in | Dialogue word budget; the time-budget target |
| Echo tableau cost (posing many figures) | Reuse NPC base meshes in fixed poses; translucent shader hides detail |
| 8 GB unified memory | Texture budget, KTX2, render scale cap |
