# Decision Register & Open Questions

**Version:** 0.12 (Mission 2 "Kethven, the Kept Name" built, 2026-12-30)
Lore details: [`LORE_PROPOSALS.md`](LORE_PROPOSALS.md) (IDs `L-xx`). Architecture: [`TECHNICAL_ARCHITECTURE.md`](TECHNICAL_ARCHITECTURE.md) v0.2. Stack: [`TECH_STACK_EVALUATION.md`](TECH_STACK_EVALUATION.md) v0.2.

| Status | Meaning |
|---|---|
| **APPROVED** | Decided by you. Build on it. |
| **APPROVED CANDIDATE** | You're inclined; final confirmation comes with the architecture review. |
| **UNDER INVESTIGATION** | To be settled by research or a spike, against stated requirements. |
| **PROPOSAL** | My suggestion, awaiting your approval. Don't build on it yet. |
| **OPEN** | Needs information from you. |

---

## 1. Approved

### Project
| # | Decision |
|---|---|
| D-01 | React + three.js |
| D-32 | **Plain three.js for the 3D world; React for UI only** (menus, HUD, journal, dialogue, settings, inventory). Conditional on the runtime design in `TECHNICAL_ARCHITECTURE.md` §22 covering: zone load/unload without leaks · movement, camera, collision, interaction · loops without per-frame React renders · world ↔ UI communication · world state across zones · loading screens, asset failures, performance monitoring. React Three Fiber is not revisited without a concrete benefit. Principle: **React is not the engine; three.js is not loose scripts; one structured game runtime** |
| D-02 | Never commercial; a hobby project. NC/SA licenses allowed, with attribution |
| D-03 | Team: the user + Claude; no budget; free assets plus Blender |
| D-04 | Assets committed directly to the repo (no LFS; files < 50 MB) |
| D-06 | **Exploration-first** game; a small, polished, atmospheric environment over a large shallow world |
| D-24 | Deferred: hosting, gamepad, mobile, voice acting, translation |
| D-26 | No implementation until the architecture and its trade-offs are reviewed |

### World and story (lore IDs in `LORE_PROPOSALS.md`)
| # | Decision | Lore |
|---|---|---|
| D-05 | Protagonist: an ordinary traveller, fixed character; name, appearance and backstory deferred; the world is the main character | — |
| D-07 | Region: Nythvale | L-01 |
| D-08 | Burial custodian, not a priest | L-02 |
| D-09 | Incident: funeral-procession drowning; the custodian's rite was done out of compassion, not villainy | L-10–L-13 |
| D-10 | The Hollow stays subtle; not revealed or explained in Mission 1 | L-30 |
| D-11 | Sanctuary: older Nymara-associated structure under an Elyndra burial ground; origin mysterious | L-20, L-21 |
| D-12 | Endings **Break** and **Contain**; "carry the memories" rejected | L-60, L-61, L-56 |
| D-13 | Endings depend on discoveries and are carried out in the world | L-63 |
| D-27 | **The Unfinished Funeral:** the villagers perform it; the traveller contributes the names; six-name thresholds (6 / 3–5 / <3); requires the custodian's or the elder's support | L-62 |
| D-28 | **Leave:** always available, regardless of discoveries or relationships; a legitimate outcome | L-64 |
| D-29 | Village name: **Morhal** | L-65 |
| D-14 | Enemy: pale lake-dwellers; not the Hollow | L-40, L-31 |
| D-30 | Lake-dwellers are **separate from the drowned villagers**; altered by the lake or the sanctuary's Resonance; **exact origin uncertain** | L-41, L-45 rejected |
| D-16 | The relic reacts to the traveller; the explanation stays open; no innate Resonance ability is established | L-50, L-51 |
| D-17 | Echo is the primary investigation mechanic (provisional); fragments at specific places | L-52, L-53 |
| D-31 | **Echoes are subjective, incomplete impressions and can contradict each other**; players compare them with physical evidence, inscriptions and testimony | L-54 |
| D-18 | Strain: distortion is fine; memory effects temporary and cosmetic only; never remove needed information | L-55 |

### Gameplay, look, themes
| # | Decision |
|---|---|
| D-19 | Combat: light, heavy, dodge, stamina; Story mode lets players avoid or skip it |
| D-20 | Weapon: walking staff |
| D-21 | ~~Art: stylised painted low-poly, atmospheric and coherent, not generic~~ **Superseded 2026-12-27 by D-54** (grounded painterly realism) |
| D-22 | AI images: concept and reference only |
| D-23 | Mature, not graphic; content note on the title screen |

---

### Architecture (approved 2026-12-26)
| # | Decision | Reference |
|---|---|---|
| D-33 | **Overall architecture approved**: central `Game` runtime, independent systems with an explicit lifecycle, resource ownership, fixed-step simulation, narrow React interface (§22.0–22.7) | Architecture §22 |
| D-34 | **Fixed 60 Hz simulation**, independent of rendering; accumulator; **max 5 catch-up steps** per frame, backlog discarded after freezes; interpolated rendering; game-time timers | §22.2 |
| D-35 | **Cleanup covers all zone-owned resources:** three.js resources, event listeners, timers, audio sources and nodes, animation mixers, in-flight loads, async callbacks; shared assets (incl. audio buffers and clips) **reference-counted** | §22.1 |
| D-36 | **Versioned save format** with migrations, a fact-rename table, validation against the fact registry, a clear incompatibility and recovery path (including declared breaking bumps during development), and a backup autosave | §13.1 |
| D-37 | **Level validation on zone load** (and in CI): name grammar, near-miss detection, unique IDs, content cross-check, required metadata, suggestions; dev error panel; broken objects disabled and marked | §4.4 |
| D-38 | **UI state: small custom store**; Zustand stays an option if complexity justifies it; **the runtime is independent** of the choice (minimal subscribe/snapshot protocol; only `ui/bind.ts` knows) | §22.4 |
| D-39 | **Fights reset on zone exit**; persistent consequences are world facts | §22.5 |
| D-40 | Dev workflow: UI/content hot reload, code reload with resume, dev GLB live reload | §22.7 |
| D-41 | Blender as the level editor with naming conventions; baked lighting as the core approach; testing approach per §18; TypeScript strict | §4, §3, §18 |
| D-42 | **Sequencing:** collision test → movement and camera validated in a **small test environment** → **your review of the test results and final architecture** → only then vertical-slice implementation. Passing the collision test does not authorise building gameplay systems | Roadmap Stage 2 |

### Stage 2 test outcomes (approved 2026-12-26, see `TECH_TEST_RESULTS.md`)

| # | Decision | Where |
|---|---|---|
| D-43 | **Collision: three.js Octree + Capsule, no physics engine.** three-mesh-bvh and Rapier not needed (resolves I-01). Includes the Octree max-bounds workaround | Results §4.2 |
| D-44 | **Floating-capsule controller** approved, replacing the push-out + step-up design. Obstacles under `stepHeight` (0.35 m) are stepped over | Results §4.1, Architecture §6, §22 |
| D-45 | **Movement/camera feel accepted as the baseline** ("okay for now") after the feel pass. Polish continues once real assets exist | Results §4.6 |
| D-46 | **Blender installed** (5.3.1, confirmed 2026-12-26; already used headless to trim the character). Stage 3 tests the real pipeline: Blender → GLB → name/metadata validation | Roadmap Stage 3 |
| D-47 | **Stage 3 includes:** merging static meshes per material (draw calls), `CAM_` camera volumes from Blender, and a heap-snapshot leak check across zone reloads | Results §4.3–4.4, §5 |
| D-48 | **CC0 rigged character:** research authorised; the two free Quaternius Standard downloads were approved and done. The neutral UAL Mannequin is in use; the free Base Characters (Superhero only) are unused. **Further downloads still need your approval** | Results §4.7 |

| D-49 | **Architecture v0.3 approved** (including §23, changes from the Stage 2 test). **Stage 3 onward is authorised**: foundation completion, then the vertical slice per the roadmap. This closes the D-42 gate | Architecture v0.3, Roadmap |
| D-50 | **Stage 3 foundation built; gate passed** (zone round-trips ×5 with no leaks, save fixtures, broken-GLB validation). KTX2, content-module HMR and the rebinding screen deferred with reasons. Awaiting review | STAGE_3_RESULTS.md |
| D-51 | **Stage 4 build (greybox): done except items that need you.** Village + sanctuary greyboxes (layouts **[PROPOSAL]**), doors, interaction (inspect/read), lantern with raking light, following sun, audio v1, lightmap bake test. Made without you, so please review: (a) the lantern's always-on dim glow is **[RECOMMENDED]**, not in the GDD; (b) all audio is synthesised placeholder, to be replaced in the audio pass; (c) lightmaps work, so the recommendation is baked indirect/interior light per building plus a live sun | LEVEL_VILLAGE.md, LEVEL_SANCTUARY.md, Roadmap Stage 4 |
| D-52 | **Stage 5 systems built (greybox), for review.** The clue → conclusion graph is a **[PROPOSAL]** (INVESTIGATION_MISSION1.md); please check especially: (a) the plausible-but-wrong conclusion *“The custodian is hiding a crime”*, which later conclusions overturn (it supports L-12: compassionate, not a villain); (b) the sanctuary door barred until *“the custodian goes beneath the mound”*; (c) keys J (journal) and B (board); (d) hints appear after 3 failed connections. All clue text is placeholder | INVESTIGATION_MISSION1.md, Roadmap Stage 5 |
| D-53 | **Stages 6–8 built (greybox), for review.** All writing is placeholder paraphrasing the GDD (no new canon; NPCs are roles only). Please check: (a) each villager's conversation and whether the line variants feel right; (b) the custodian stays compassionate whether forgiven or accused (L-12); (c) Echo strain/distortion strength; (d) the six household marks are placeholder symbols (ring, two lines, hook, cross, wave, triangle) awaiting lore; (e) combat: eyeless lake-dwellers hunting by sound is a **[PROPOSAL]**; (f) the four epilogue texts; (g) CC0 textures (Poly Haven, ~11.5 MB) as the realism baseline | Roadmap Stages 6–8, public/assets/textures/CREDITS.md |
| D-58 | **B2 longhouse kit built [BUILT 2026-12-29, for your review]**. Parameterized procedural timber hall (`tools/longhouse.py`) used for all 4 enterable village houses. Repeatability proved: 3 different houses from the same kit with zero hand edits (croft 7×6 m, house 11×8 m, hall 16×9 m). House visual tris 7,260–11,776 each. 12 materials, 5 runtime texture sets (shared cache 80 MB, KTX2 deferred). Village visible tris 265,656 (under 300k guard). See `benchmark/B2_RESULTS.md` |
| D-55 | **Five distinct regions; Morhal sets standards, not the look [APPROVED 2026-12-27]**. Nythvale's winter is only the opening. Verdant Reach, Ashen Peaks, Thalassar and Solmere each get their own kit, materials, vegetation, weather, look and soundscape. Code is shared and per-region data lives in `zones.ts` (`region`, `look`), `content/audio.ts` and the `shared/` vs `<region>/` asset folders. The travel order and region-to-act mapping stay **open** (campaign structure). See art direction §1.2a and architecture §16 |
| D-56 | **Audio: sourced recordings only, native Web Audio [APPROVED direction 2026-12-27; v1 built]**. CC0 from Freesound and OpenGameArt, each licence verified on its source page, with a per-file ledger. No synthesised audio ships, and the procedural placeholder engine was removed. Beds and music are streamed, one-shots decoded, spatial loops use PannerNodes. Shuffle-bag variants, surface footsteps, zone crossfades and cleanup on zone exit. Sonniss and Pixabay are held for your licence reading. See `AUDIO_PIPELINE.md` |
| D-57 | **B3/B4 implementation within D-54 [BUILT 2026-12-27, for your review]**. Photo-card firs from the CC0 Poly Haven fir twig atlas; trodden paths painted into the terrain (no road slabs); static merges bucketed per 48 m cell for culling; **first-person view** (V / d-pad up) as you asked; a **draft traveller** from MPFB2 (CC0) with retargeted UAL clips, face covered by hood and scarf so appearance stays open (D-05). See `benchmark/B3_PROGRESS.md`, `benchmark/B4_PROGRESS.md`, `benchmark/B5_CINEMATIC.md` |
| D-59 | **Playable slice pass [BUILT 2026-12-30, for your review]**. (a) Final Mission 1 object writing and epilogues with the GDD §17.4 modifiers (roles only; nothing unexplained gets explained). (b) Five villagers built from MPFB2 + MakeHuman community assets (`tools/build_characters.py`; CC0 / CC BY, per-asset licences in `characters/CREDITS.md`; AGPL-marked assets excluded). NPC looks are a slice choice, not canon. (c) Traveller re-dressed in a hooded travelling robe, wool trousers and boots; face still hidden (O-04 stays open). (d) Opening rebuilt on the real render path (`benchmark/B5_CINEMATIC.md`). (e) Scripted playthrough: every clue, mark, name, conclusion, both puzzles and the funeral ending reached in the running game; one blocker fixed (standing-stone focus). Player guide: `WALKTHROUGH.md` |
| D-60 | **Mission 2 "Kethven, the Kept Name" [BUILT 2026-12-30, for your review]**. Nythvale winter hamlet north of Morhal reached by road once Mission 1 has any ending (M1 `ending` untouched; M2 `m2.ending` stores Release/Keep/Cut; no schema bump). 7 buildings (4 enterable), 16 clues, 7 conclusions (with `warden_left_him` overturned by `warden_truth`), four-turning-stones rite puzzle, 3 endings, 4 role-only villagers with models and reused CC0 voice clips. M1 ending sets Kethven's arrival notice and every M2 epilogue's closing line. K skip is mission-aware. Design, defaults chosen for owner questions Q1–Q7, and **[PROPOSAL]** lore additions (Kethven, road-stone custom, account stone) are in `docs/MISSION2_DESIGN.md`; player guide `docs/WALKTHROUGH.md` |

---

## 2. Approved candidates

| # | Item | Notes |
|---|---|---|
| C-01 | **Vite** (build tool) | Used in the Stage 2 test; confirmed by its results |
| C-02 | **Vitest** (tests) | Used for deterministic simulation tests in Stage 2 |

---

## 3. Under investigation

| # | Item | Status | How it gets decided |
|---|---|---|---|
| I-01 | **Collision approach** (Rapier needed?) | **Test APPROVED** (D-42). Expectation: no physics engine needed | Stage 2a: Octree + Capsule → three-mesh-bvh → Rapier only if both fail. **Movement feel is the priority**, not only technical correctness |
| I-02 | **Ink** | Not committed; typed TS dialogue data planned | Revisit if dialogue exceeds ~10k words, branches deeply, or a non-programmer writer joins |
| I-03 | Naming system consistency | Nythvale system drafted (`LORE_PROPOSALS.md` §8) | Check against rough sound profiles for all five regions |

---

## 4. Proposals awaiting approval

### 4.1 Lore proposals
| ID | Proposal |
|---|---|
| L-03 | Early winter, partly frozen lake |
| L-14 | Six drowned |
| L-15 | The forgetting spreads through connected water (basis of the Contain ending and the sluice puzzle) |
| L-22 | Sanctuary architecture details |
| L-41a | Lake-dweller appearance and sound-drawn behaviour |
| L-42–L-44 | Creature evidence, non-hostile small ones, reactions to the ending |
| L-54a | Echoes come from the memories given to the water (implied, not stated) |
| L-66 | Held-name tradition (liked; stays a proposal until I-03) |

### 4.2 Design proposals (non-lore)
| Item | Where |
|---|---|
| Time budget (~50% exploring, conversation ≤ 10–15%) | GDD §1 |
| Lantern raking-light mechanic | GDD §8.3 |
| Echo as frozen tableaux | GDD §16 |
| Three puzzles; marks kept separate from names | GDD §10, systems §14 |
| Combat avoidance through sound and lantern light | GDD §11 |
| Slice size: 45–60 min, 2 zones, 4 interiors, 5 NPCs, ~2,000 words of dialogue | Vertical slice §2 |

---

## 5. Open (needs information from you)

| # | Question | Why it matters |
|---|---|---|
| O-01 | **Your Mac's exact model** (Apple menu → About This Mac: model, year, and the graphics line under More Info / System Report → Graphics/Displays) | Sets the reference device and performance tiers. **Not locked.** Until confirmed, budgets target Intel Mac integrated graphics (the weaker case). Note: a hardware query from this session reported a MacBook Air M1. I'm not assuming you have two machines; your check settles it |
| O-02 | **Audio licences beyond CC0:** may we use Sonniss GDC and Pixabay audio, whose licences allow use in games but forbid redistributing the raw files? A browser game serves them as plain files. Until you decide, CC0 only (D-56) | Widens the pool of professional recordings |
| O-03 | **Freesound originals:** a free Freesound account would let you download the original WAVs of the 26 CC0 sounds; we currently ship from 128 kbps previews | Higher fidelity; the pipeline re-encodes them unchanged |
| O-04 | **The traveller's appearance (D-05)** now matters for B4: build, age, gender presentation and skin tone. The draft keeps it open (hood and scarf). Your choice sets the MPFB settings and a skin texture | The face and hands can then be finished |
| O-04b| **MakeHuman CC0 clothing in B4 (2026-12-29)**: `rehmanpolanski_viking_tunic`, `rehmanpolanski_viking_pants`, `rehmanpolanski_viking_boots`, `donitz_monk_robe_hood` from `suits02_cc0` pack. Fitted to MPFB2 body/rig. Face remains covered (hood + scarf). Textures embedded in GLB at 512 px. Triangles 16,769 (budget 20k). See `benchmark/B4_PROGRESS.md` **Update 2026-12-30:** the Viking tunic, trousers and boots are no longer used (see D-59). |
| O-01 (update 2026-12-27) | **Detected on the development machine:** MacBook Air (MacBookAir10,1), Apple M1, **7-core GPU**, 8 GB, 2560×1600 Retina; Chrome 156 via ANGLE/Metal. B1 benchmark numbers were measured on it. **Please confirm whether this is the reference device.** Tiers stay provisional until you do (D-54 e) | Confirming it turns the provisional Medium tier into the measured baseline |

---

## 6. Deferred (no action needed)

Hosting (itch.io likely; the repo is now public on GitHub), mobile, voice acting, translation, protagonist name and appearance, more regions, whether the deep mysteries are ever answered.

---

## 7. Lore tensions

| # | Item | Resolution |
|---|---|---|
| E1 | "Priest" vs. Nythvale institutions | Burial custodian (D-08) |
| E2 | Supernatural abilities vs. an ordinary protagonist | Relic-based Echo, cause open (D-16) |
| E3 | Hostile entity vs. "the Hollow is no boss" | Lake-dwellers (D-14, D-30) |
| E4 | Local resolution without answering canon mysteries | D-10, D-11 |
| E5 | "Carry the memories" made the protagonist central | Replaced by the Unfinished Funeral (D-27) |

No contradiction between the brief and the Lore Bible remains open.
