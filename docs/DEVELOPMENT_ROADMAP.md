# Development Roadmap

Relative complexity: **S** (days) · **M** (1–2 weeks) · **L** (several weeks) · **XL** (month+) — for one developer with AI assistance. **Not a schedule**; it's a sizing aid. Each stage ends with a **gate** — a check before moving on.

---

## Stage 1 — Research & design · *M* · **(architecture approved 2026-12-26; reference hardware still open)**

- Planning documents (this set).
- Your review; answer `OPEN_QUESTIONS.md`.
- Approve: stack, region, protagonist direction, Resonance source, mission premise, art direction.
- Write first **ADRs** (architecture decision records) for approved choices.

**Gate:** decisions in `OPEN_QUESTIONS.md` §"Blocking" answered.
**Risk:** analysis paralysis — keep slice-only decisions in scope; defer the rest.

## Stage 2 — Technical test: collision, movement and camera · *S–M* · **[APPROVED to run]**

**Purpose:** validate the **core movement and camera experience** in a small test environment *before* any gameplay system is built. **Feel is the priority.** Collision that is technically correct but feels bad is a failed test.

**2a. Collision test (1–2 days)** [APPROVED 2026-12-26]
- Compare, in the same test course: **three.js Octree + Capsule** → **three-mesh-bvh** (if needed) → **Rapier** (only if both fail).
- Measure: stability on steps and slopes, jitter, tunnelling at run speed, collision cost per step on the reference machine, and the size of our own collision code.

**2b. Movement and camera in a small test environment**
- **Test course (greybox, not the village):** stairs at several step heights; ramps at 20°, 30° and 40°; a 0.9 m doorway; a narrow corridor; a low-ceilinged room; cluttered furniture; a patch of uneven terrain; a ledge drop; one small outdoor area with sightlines to judge walking pace; one tight interior to stress the camera.
- **Built (minimal, but structured as in architecture §22, so it isn't throwaway):** Vite + TypeScript project; `Game` runtime with the fixed 60 Hz step, catch-up limit and interpolation; input and pointer lock; GLB loading of the test course; the chosen collision approach; player controller (walk, run, turn, step-up, slope limit, ground snap); spring-arm camera with collision and mode blending (explore + inspect stub); a CC0 placeholder character with idle/walk/run; dev tuning panel; performance overlay.
- **Explicitly not built:** facts, interaction, journal, dialogue, NPCs, combat, Echo, save/load, real UI. The React UI is limited to a minimal shell (start screen, pause) to prove the canvas/overlay split.

**Feel criteria** (judged by playing, not just reading numbers):
- Starts and stops are responsive but not twitchy; turning feels natural; the walk pace suits slow exploration; run is clearly faster.
- No jitter, popping or sticking on stairs, slopes, thresholds or furniture edges; no sliding when standing on slopes.
- The camera never clips through walls in the tight interior, never snaps abruptly, and recovers smoothly after obstructions.
- Mouse look feels consistent at different frame rates (fixed step + interpolation verified at 30 / 60 / 120 fps).
- You and at least one other person rate movement and camera **≥ 4/5**.

**Technical criteria:** collision ≤ 1 ms per step; frame time within budget on the reference machine; no backlog spirals after a simulated freeze (catch-up limit verified).

**Deliverable:** `docs/TECH_TEST_RESULTS.md`, with the approaches tried, measurements, the chosen collision approach and why, the tuned movement and camera values, open issues, and any architecture changes it implies.

**Gate (your review):** you review the test results **and the final architecture**. **Passing the collision test alone does not authorise building gameplay systems.** Vertical-slice implementation starts only after this review.
**Risks:** highest feel risk in the project; camera clipping in interiors; the temptation to keep polishing (timeboxed).

## Stage 3 — Foundation completion · *M* · (after the Stage 2 review authorises the slice)

- Facts store with typed registry, condition evaluator, event bus (+ unit tests).
- Save/load with versioned envelope, migrations, validation and backup slot (architecture §13.1) (+ fixture tests).
- Zone manager with reference-counted asset cache, per-zone disposer covering all resource types, round-trip leak check (§22.1).
- Level validator (§4.4), shared by the runtime and CI.
- Asset pipeline v1: Blender export conventions → glTF-Transform → KTX2/meshopt loading; asset budget report.
- `GameApi` with the custom UI store; loading screen; error screens (§22.6).
- Dev workflow: UI/content hot reload, code reload with resume, dev GLB live reload (§22.7).
- CI: typecheck, tests, level validation, asset budgets, build.

**Gate:** greybox zone round-trips ×5 with no leaks; save fixtures pass; the validator reports a deliberately broken test GLB correctly.

## Stage 4 — Environment & interaction · *L*

- Greybox both zones fully (village + sanctuary) with collider proxies; zone transitions + preloading.
- Interaction system (focus scoring, prompts), inspect view, document reader.
- Audio engine v1 (buses, ambience zones, footsteps).
- Lighting approach validated: bake one building's lightmap end-to-end.
- Performance check on reference hardware with greybox density.

**Depends on:** Stage 3.
- **Exploration playtest in greybox** (the game is exploration-first, so this is the most important early gate after movement feel).
- **Art test:** one building plus a patch of burial ground at final quality, to prove the style is "atmospheric, not generic low-poly".

**Progress (branch `stage-4-environment`):**
- [x] Village greybox (`LEVEL_VILLAGE.md`) and sanctuary greybox (`LEVEL_SANCTUARY.md`), layouts **[PROPOSAL]**; doors between zones (TRIG_ with zone/spawn), arrival point chosen before systems enter.
- [x] Interaction v1: content registry (`src/content/interactables.ts`, placeholder text from GDD §17.3 only), INT_ binding cross-checked by CI, focus scoring (3 m, angle-weighted, line of sight, 15 Hz), prompt, inspect (camera orbits the object, vignette, caption), document reader. 22 interactables across both zones with stand-in props.
- [x] Lantern (F): carried glow + raised spotlight; RAKE details (worn names on six burial markers) revealed by raking light.
- [x] Sun shadow box follows the traveller (texel-snapped, ~2.9 cm/texel).
- [x] Audio v1: buses, ambience zones (zone default / interior / TRIG_ ambience) with crossfades, footsteps by surface. All sounds synthesised placeholders.
- [x] Lightmap bake test end to end on the widow's house (`tools/bake_lightmap.py`, ~15 s CPU bake, applied on UV channel 1).
- [ ] **Needs you:** greybox exploration playtest; performance check on the reference machine (O-01 still open); art test (final-quality building + burial-ground patch; needs an art-direction decision).
- [ ] Later polish: focus highlight (needs real materials), notice points, use/pickup kinds (Stage 5 with clues).

**Gate:** both zones walkable; inspect, read and lantern work; testers enjoy exploring the greybox; the art test is approved; performance targets met on the reference machine (model pending confirmation).
**Risks:** lightmap workflow complexity; zone-transition memory leaks.

## Stage 5 — Investigation & narrative systems · *L–XL*

- Evidence definitions, collection, journal (Questions/Evidence/People).
- Evidence board: connect, conclusions, wrong/plausible combos, hint ladder.
- Quest engine (data stages over facts).
- Save/load (snapshot, slots, versioning, export) — now, because facts exist.
- Slice evidence/deduction content in greybox; **paper/greybox playtest the mystery.**

**Progress (branch `stage-5-investigation`, stacked on Stage 4):**
- [x] Clues (23), conclusions (9, each ≥ 2 routes, one plausible-but-wrong), recording from inspect/read and the lantern. Graph: `INVESTIGATION_MISSION1.md` **[PROPOSAL]**.
- [x] Evidence board (B), journal (J) with questions/clues, hint ladder, discovery notices.
- [x] Quest derived from facts; sanctuary door gated on a conclusion; ending availability conditions (GDD §17.4) with tests.
- [x] Save/load menu: slots, autosave at doors, export/import (versioning and migrations existed since Stage 3).
- [ ] **Needs you:** greybox playtest of the mystery (gate). Journal People/Places tabs wait for NPCs (Stage 6).

**Depends on:** Stage 4 (interaction), Stage 3 (facts).
**Gate:** testers solve the mystery in greybox with placeholder text; ≥ 70% can explain the truth.
**Risks:** **design risk** — mystery too hard/easy; board UX clunky. Iterate here, it's cheap now.

## Stage 6 — NPCs & dialogue · *L*

- Dialogue as typed TS data (Ink deferred; revisit only if dialogue outgrows ~10k words).
- Dialogue runner, facts bridge, dialogue UI, camera framing, evidence presentation, contradictions.
- NPC definitions, FSM brains, waypoint movement, look-at, fact-driven behaviour rules, trust.
- Barks.
- Write slice conversations.

**Progress (branch `stage-6-8`, stacked on Stage 5):**
- [x] Five villagers (roles only): custodian, widow, elder, hunter, child. Placed by fact rules (they gather at the burial ground after endings A/C), turn toward you, keep personal space, bark.
- [x] Dialogue as typed data with line variants by trust/story state; runner with effects, evidence presentation, trust (-3..3). Cinematic box: typewriter, nameplate, mood word, dimmed asked choices.
- [x] Testimony clues feed the board; the hunter's path is a second way into the sanctuary.
- [ ] **Needs you:** read every conversation; waypoint walking skipped (NPCs stand at their spot).

**Depends on:** Stage 5.
**Gate:** full investigation playable start → sanctuary access with real dialogue.
**Risks:** writing volume; dialogue content errors (mitigate: content validation tests).

## Stage 7 — Combat & abilities · *L*

- Combat core: light/heavy/dodge, stamina, hitboxes from animation windows, hit-stop, feedback.
- Enemy FSM with telegraphs, attack tokens; one enemy type.
- Echo ability + Strain + VFX + reveal mechanics.
- Sanctuary puzzles (sluice + memorial stones).
- Difficulty settings incl. Story mode.

**Progress (branch `stage-6-8`):**
- [x] Staff combat: light combo, heavy, dodge with i-frames, stamina, hit-stop. Three eyeless lake-dwellers that hunt by sound (walking past is viable), telegraphs, one attacker at a time. Falling never ends the game.
- [x] Echo (hold Q, after the relic): tableaux at two sites, directional pull elsewhere, Strain with screen/audio distortion (adjustable).
- [x] Marks door (household marks from clues, in procession order) and sluice (three gates).
- [x] Difficulty: Story (no pursuit, less damage), Normal, Hard.
- [ ] **Needs you:** rate combat feel and whether Echo is used voluntarily (gate). Hitboxes are timed windows, not animation-driven (no staff animation yet).

**Depends on:** Stage 2 (controller), Stage 5 (facts/evidence for Echo + puzzles).
**Gate:** combat encounter rated "fine or better" by testers; Echo is used voluntarily.
**Risks:** combat feel time sink → **hard timebox**; animation sourcing for enemy.

## Stage 8 — First playable mission (vertical slice) · *XL*

- Confrontation + decision + 3 consequence states (village variants via facts).
- Art pass: kitbashed environments, characters, lightmaps, materials, VFX.
- Audio pass: SFX, ambience, music cues.
- UI polish, settings, accessibility options, title/credits (with asset attributions).
- Full playthrough loops for all 3 outcomes.

**Progress (branch `stage-6-8`):**
- [x] Four endings (break the seal, contain, funeral, leave) carried out in the world, with epilogues; village consequence state via facts.
- [x] Title and pause menus, settings (difficulty, sensitivity, invert Y, volumes, distortion, text size, contrast), credits with attributions, controls always on screen.
- [x] Environment realism, first pass: CC0 Poly Haven textures (triplanar), log cabins, layered pines, boulders.
- [ ] Art pass beyond that (characters, sanctuary detail, VFX), audio pass (music, recorded SFX): blocked on art direction.
- [ ] **Needs you:** full playthroughs of all endings (gate).

**Depends on:** Stages 4–7.
**Gate:** `VERTICAL_SLICE_PLAN.md` acceptance criteria.
**Risks:** art consistency; scope creep in consequence states.

## Stage 9 — Testing & optimisation · *M–L*

- Performance pass against budgets on all tiers and browsers.
- Memory leak tests across transitions.
- Save-compatibility tests (load old saves after changes).
- External playtests (5–10 people), surveys; fix pacing/clarity.
- Bug bash; accessibility review.
- Public playtest build (itch.io, unlisted or public).

**Progress (branch `stage-6-8`):**
- [x] Memory across transitions: 10 village ↔ sanctuary round trips keep geometries, textures and shader programs flat; heap returns to baseline.
- [x] Save compatibility: a frozen Stage 5 save loads in the current game (`saveCompat.test.ts`; add a fixture per release, never regenerate).
- [x] Accessibility basics: reduced motion, text size, high contrast, adjustable distortion, Story difficulty, keyboard-only dialogue, controls always on screen.
- [ ] Performance against budgets on real tiers: **needs the reference Mac (O-01)**. Known items: textures are 1k JPG (~95 MB GPU uncompressed; KTX2 or a low tier would cut it), main bundle 1.0 MB (284 kB gzip).
- [ ] **Needs you:** external playtests (5–10 people), bug bash, public itch.io build (publishing needs your go-ahead).

**Gate:** slice is shippable as a public demo.

## Stage 10 — Expansion · *XL+*

Only after the slice validates the concept:
- Remaining Act I content (more of Nythvale; a second settlement or forest).
- Gamepad support; block/parry; lock-on.
- Additional Resonance expression(s) per approved magic rules.
- Day/night and NPC schedules if design calls for them.
- Navmesh for richer enemy AI.
- Cutscene/timeline tooling.
- Content validation tooling (lint facts, quest reachability).
- Consider WebGPU, voice acting, localisation, mobile.

**Progress (branch `stage-6-8`), engineering only; content waits for the slice to validate and for lore:**
- [x] Gamepad (standard mapping): sticks move/look with deadzone, buttons per action. Menus and dialogue choices still need mouse/keyboard.
- [x] Content validation already exists as typed fact keys (tsc), dialogue reachability tests, and four ending playthrough tests.
- [ ] Everything else here (Act I content, block/parry, lock-on, new Resonance, schedules, navmesh, cutscenes) waits on design and lore decisions.

---

## Dependency overview

```
1 Design ─▶ 2 Foundation ─▶ 3 Movement/Camera ─▶ 4 Environment/Interaction
                    │                                   │
                    └──(facts)──────────────▶ 5 Investigation/Narrative ─▶ 6 NPCs/Dialogue
                                                        │                        │
                         3 ─────────────────────▶ 7 Combat/Abilities ◀───────────┘
                                                        │
                                                        ▼
                                              8 Vertical slice ─▶ 9 Test/Optimise ─▶ 10 Expansion
```

Stages 6 and 7 can overlap partially (different people or alternating focus). Art sourcing (Stage 8) can start in parallel from Stage 4 once art direction is approved.

## Top risks (project-wide)

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| 1 | Movement/camera feel never "clicks" | Med | High | Technical test and feel gate at Stage 2 |
| 2 | Investigation is opaque or trivial | Med | High | Greybox playtests in Stage 5; hint ladder; multiple routes |
| 3 | Scope creep (open-world drift, more systems) | High | High | Slice-only scope; postponed list; gates |
| 4 | Performance on integrated GPUs | Med | High | Budgets from Stage 2; reference device; baked lighting |
| 5 | Asset style inconsistency / licensing problems | Med | Med–High | One kit family; license ledger from first asset |
| 6 | Writing volume underestimated | High | Med | Short conversations; lock evidence before dialogue |
| 7 | Lore drift (accidental canon) | Med | Med | `[LORE PROPOSAL]` tagging; approval workflow |
| 8 | Library churn (three.js releases / WebGPU) | Med | Low–Med | Pin versions; standard materials; upgrade deliberately |
| 9 | Combat eats disproportionate time | Med | Med | Hard timebox; minimal moveset |
| 10 | Save corruption across versions | Low | High | Versioned schema + migrations + tests + export |
