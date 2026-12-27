# Technical Architecture (v0.3, final review after Stage 2)

**Version:** 0.3 (2026-12-26). v0.2 was approved before coding; v0.3 folds in what the Stage 2 technical test changed (**§23 lists every change**). **Purpose:** the final review before the vertical slice is authorised. Each area states the approach, the trade-offs, and what would make us change it.
**Stack basis:** `TECH_STACK_EVALUATION.md` v0.2. Items marked **[INVESTIGATE]** are settled by a spike before they're built on.

Contents: 1 Principles · 2 Overview · 3 Rendering · 4 Scene structure and level authoring · 5 Game loop · 6 World-state management · 7 Interaction · 8 Player, camera, collision · 9 NPCs, enemies, combat · 10 Dialogue · 11 Investigation, quests, endings · 12 Echo, strain, lantern · 13 Save/load · 14 UI · 15 Audio · 16 Asset pipeline · 17 Performance architecture · 18 Testing approach · 19 Folder structure · 20 Known ceilings · 21 Review checklist · 22 Runtime design · 23 Changes from the Stage 2 test

---

## 1. Principles

1. **Small and polished first.** The architecture serves one small, dense environment. Nothing is built "for later".
2. **Game logic is plain TypeScript.** It doesn't import React. Only rendering modules import three.js. Logic is testable without a browser.
3. **Blender is the level editor.** Geometry, collision, triggers and gameplay anchors are authored there; code binds behaviour to names.
4. **One source of narrative truth: the facts store.** Quests, dialogue, interactables, NPC behaviour, endings and saves all read it.
5. **Content is data.** Clues, conclusions, conversations, endings, NPC rules: typed data files, validated by tests.
6. **We own the frame loop.** Explicit update order; no hidden per-frame work.
7. **Few dependencies.** Shipped runtime: `three`, `react`, `react-dom`.

---

## 2. Overview

```
┌───────────────────────── Browser page ─────────────────────────┐
│  React DOM UI (overlay)                                        │
│  HUD · prompts · journal · evidence board · dialogue · menus   │
│        ▲ subscribe (useSyncExternalStore)   │ intents          │
├────────┼──────────────────────────────────┼────────────────────┤
│        │        Game core (plain TS)       ▼                   │
│  facts store · events · conditions · clues/conclusions ·       │
│  quests · endings · dialogue runner · NPC/enemy brains ·       │
│  interaction · player controller · camera rig · save/load      │
│        ▲ reads world queries          │ drives transforms      │
├────────┼──────────────────────────────┼────────────────────────┤
│        │     Engine layer (three.js)  ▼                        │
│  renderer · zone loader/binder · collision (Octree/BVH) ·      │
│  animation mixers · audio · materials/effects · asset cache    │
├────────────────────────────────────────────────────────────────┤
│  <canvas> (WebGL2)                                             │
└────────────────────────────────────────────────────────────────┘
```

**The boundary between React and the game** is one-directional and narrow:
- The **UI reads** state through store subscriptions.
- The **UI sends intents** (e.g. `chooseDialogueOption(2)`, `connectClues([a,b])`, `openJournal()`) to the game core.
- The game core never imports React.

---

## 3. Rendering approach

**[APPROVED 2026-12-26]:** plain three.js `WebGLRenderer` (WebGL2) on one `<canvas>`, with React rendering only the DOM overlay above it. The approval is conditional on the runtime design in **§22**. React Three Fiber is not revisited unless research shows a concrete benefit that outweighs the extra abstraction.

| Area | Approach |
|---|---|
| Renderer settings | sRGB output, ACES or AgX tone mapping, `powerPreference: 'high-performance'`, antialias only on High (or cheap FXAA in the grading pass) |
| Resolution | Render scale capped per quality tier (independent of screen pixel density); canvas CSS-sized to the window |
| Lighting | **Baked lightmaps + AO** for static geometry (Blender); one directional light (low sun / moonlight) with a tight shadow frustum that follows the player; hemisphere light for dynamic objects; lantern spotlight (no shadows on Low) |
| Materials | `MeshStandardMaterial` / `MeshLambertMaterial` for most things; three custom shader materials only: **Echo** (translucent, ripple), **raking-light reveal** (detail fades in by lantern angle), **water/ice** (simple) |
| Atmosphere | Built-in fog (exponential); textured light-shaft cards; particle snow (instanced, small) |
| Post | One full-screen pass: colour-grading LUT + vignette + strain distortion (+ FXAA where needed). No post-processing library |
| Shader warm-up | `renderer.compile(scene, camera)` during the loading screen, to avoid first-sight stutter |

**Trade-offs:** baked lighting gives the best look per GPU cost, but static geometry can't be lit dynamically, and re-baking costs time when the layout changes. Mitigation: greybox and layout are locked before the bake (roadmap order).

**Would change if:** the reference GPU easily exceeds budgets (add real-time shadows/effects on High), or WebGPU becomes the stable default in three.js and gives clear wins.

---

## 4. Scene structure and level authoring

### 4.1 Zones

Two zones: **Morhal village** (outdoor) and **the sanctuary** (interior). One zone is loaded at a time. Transition: fade out → dispose the old zone → load and bind the new one → warm up shaders → fade in. The next zone is **preloaded** (downloaded and parsed, not added to the scene) when the player is near a transition point.

Persistent objects (traveller, camera rig, lantern, audio listener) live outside zones and survive transitions.

### 4.2 Scene graph

```
Scene
├── Persistent
│   ├── Traveller (skinned mesh, lantern socket)
│   ├── CameraRig (pivot → arm → camera)
│   └── Sky/Fog/Sun
└── ZoneRoot (replaced on transition)
    ├── Static (merged, lightmapped render meshes)
    ├── Props (instanced or individual, some interactable)
    ├── Characters (NPCs, enemies spawned by facts)
    ├── EchoTableaux (hidden until activated)
    └── Effects (snow, light shafts, water)
Collision world (not rendered): Octree/BVH built from COL_* meshes
```

### 4.3 Blender authoring conventions (the core of the level pipeline)

| Prefix / property | Meaning | Bound by |
|---|---|---|
| `COL_*` | Collision geometry (low-poly, hidden) | Collision builder → Octree/BVH |
| `INT_<id>` | Interactable anchor (empty or mesh) | Interaction system → content `interactables[id]` |
| `TRIG_<id>` | Trigger box (empty with box display) | Trigger system → content `triggers[id]` |
| `ECHO_<id>` | Echo site and its tableau collection | Echo system → content `echoes[id]` |
| `NPC_<id>` / `SPAWN_<id>` | NPC home point / spawn points | NPC system, zone loader |
| `WP_<graph>_<n>` | Waypoint nodes (custom property `links`) | Waypoint graph builder |
| `CAM_<id>` | Conversation/inspect camera anchors | Camera rig |
| `RAKE` custom property | Surface reveals detail under the lantern | Material binder |
| `VARIANT=<factKey>` custom property | Object visible only when a fact holds (e.g. lit windows after an ending) | Zone binder |

Custom properties export through glTF "extras" into `object.userData`.

**The zone binder** walks the loaded GLB once, finds the prefixed objects, and registers them with the systems, checking each against content definitions.

#### 4.4 Level validation [APPROVED requirement 2026-12-26]

Every zone is **validated when it loads**. The same validator runs in CI against the exported GLBs. Problems produce **useful development errors**, never silent breakage.

**Rules checked:**

| Check | Example problem caught |
|---|---|
| **Name grammar:** `^(COL\|INT\|TRIG\|ECHO\|NPC\|SPAWN\|WP\|CAM)_[a-z0-9_]+$` | `INT-portrait`, `int_portrait`, `INT_Portrait` |
| **Near-miss prefixes** (looks like a hook but doesn't match) | `INTR_portrait`, `Int_portrait`, `TRIGGER_lake` → "did you mean `INT_` / `TRIG_`?" |
| **Unique IDs** per zone | Two objects named `INT_widow_portrait` (Blender's automatic `.001` suffixes included) |
| **Content cross-check, both directions** | `INT_widow_portrait` in Blender with no content entry; content entry `interactables.widow_portrait` with no object in the zone |
| **Required metadata per type** | `TRIG_` without box dimensions; `WP_` whose `links` name a missing waypoint; `COL_` without a valid `surface` (snow/wood/stone/ice); `VARIANT=` naming an undeclared fact; `RAKE` on an object without a material |
| **Required anchors** | Zone has no default `SPAWN_`; a transition trigger references a missing spawn |
| **Collision sanity** | No `COL_` meshes at all; a collision mesh over its triangle budget; an `INT_` buried inside collision geometry and unreachable |
| **Suggestions** | Closest valid name by edit distance: "`INT_widow_portait` has no content; did you mean `widow_portrait`?" |

**Severity and behaviour:**
- **Error** (broken hook, missing required data): in **dev**, the zone still loads so you can walk around, the broken objects are **disabled and visibly marked** (a red marker in the world), and an **error panel** lists each problem with zone file, object name, rule, expected vs. found, and suggestion. In CI it **fails the build**.
- **Warning** (unused content entry, near budget): shown in the panel; CI passes.
- **Release builds:** problems are logged and the object is skipped. Validation in CI is the real safeguard, so this should never happen in a shipped build.

**Trade-offs:** Blender-as-editor means no in-browser level editor (good: nothing to build), but iteration requires an export step. Mitigation: a one-command export → optimise → reload workflow, and greyboxing stays fast.

---

## 5. Game loop

One `requestAnimationFrame` loop owned by the `Game` runtime (§22.0). Movement and collision run at a fixed 60 Hz step (§22.2):

```
frame (fixed 60 Hz simulation steps with an accumulator, max 5 catch-up steps, interpolated rendering — see §22.2; paused when the tab is hidden or the game is paused):
  1. input.poll()                       → action states
  2. player.update(dt)                  → desired motion
  3. collision.resolvePlayer()          → final position
  4. npcs.update(dt)    (brains 10 Hz, movement every frame)
  5. enemies.update(dt)
  6. interaction.update()  (focus scoring at ~15 Hz)
  7. triggers.update()     (enter/exit events)
  8. echo/strain/lantern.update(dt)
  9. camera.update(dt)     (after the player, with collision)
 10. animation.update(dt)  (mixers; distant ones throttled)
 11. audio.update()        (listener position, ambience blends)
 12. renderer.render() + post pass
```

Event-driven systems (quests, endings, journal) **don't run per frame**. They react to `fact:changed` events.

---

## 6. World-state management

### 6.1 Stores

| Store | Holds | Saved |
|---|---|---|
| **facts** | Flat typed map: booleans, numbers, short strings. Namespaces: `clue.*`, `conclusion.*`, `npc.<id>.*`, `trust.<id>`, `shared.<clue>.<npc>`, `world.*`, `ending.*`, `quest.*` | ✔ |
| **player** | Position/zone (at save time), health, stamina, strain | ✔ (strain optional) |
| **settings** | Controls, audio, quality, accessibility | ✔ (separate key; survives new games) |
| **session** | Screen, in-game mode (explore / inspect / read / dialogue / board / combat), open panels | ✘ |

**Derived, not stored:** quest stages, journal contents, ending availability, NPC current behaviour. They're computed from facts plus content.

### 6.2 Facts API (concept)

- `get(key)`, `set(key, value, source)`. `set` emits `fact:changed` and records `source` (for the debug overlay).
- **Typed key registry**, generated from content definitions: unknown keys are compile errors.
- `evaluate(condition)`. One condition language for everything:
  `{ fact, op: '=='|'!='|'>='|'<=', value }` · `{ all: [...] }` · `{ any: [...] }` · `{ not: ... }` · `{ count: [clues…], atLeast: n }` (used for the six-name thresholds).
- `snapshot()` / `restore()` for saves.

### 6.3 Events

A typed publish/subscribe bus (~30 lines): `interact`, `clue:found`, `conclusion:formed`, `fact:changed`, `trigger:enter/exit`, `dialogue:start/end`, `echo:activated`, `combat:hit`, `zone:loaded`. Systems communicate through events and facts, not by calling each other's internals.

### 6.4 UI binding

React components subscribe with `useSyncExternalStore(store.subscribe, selector)`. Rendering happens only when the selected value changes. **Nothing in the UI updates per frame.** Things that look per-frame (stamina bar animation) are driven by CSS transitions from occasional updates.

**Trade-offs:** flat string-keyed facts are simple and serialise trivially, but can sprawl. Mitigation: the typed registry plus content validation tests. **Would change if** facts exceed a few thousand or relationships get complex (move to structured, typed records per entity).

---

## 7. Interaction system

- **Candidates:** interactables within ~3 m (a distance check over the zone's interactable list; dozens, so no spatial index needed).
- **Scoring:** angle between camera forward and the object (heavily weighted), distance, and a line-of-sight ray against collision. Re-scored at ~15 Hz; the best one gets the prompt.
- **Availability:** each interactable's content entry has an optional `when` condition (facts). Unavailable ones are invisible to the system.
- **Kinds and their handlers:**
  - `inspect`: close-up camera on the object; the player rotates it; optional **notice points** (hotspots on the model that record a clue when looked at closely).
  - `read`: document UI (text from content; images optional).
  - `use`: mechanism (door, gate, lever, mark-stone). Runs a small scripted animation and sets facts.
  - `talk`: starts a conversation.
  - `pickup`: adds a key item / clue, hides or changes the object.
  - `echo`: only usable with the relic, at Echo sites.
  - `ending`: ending actions (seal stone, sluice sequence, burial-ground rite), available only when the ending's `requires` holds.
- **Feedback:** subtle rim highlight on focus (one shared material tweak, not per-object materials), prompt text, and a one-line "learned" notification when a clue is recorded.

**Trade-offs:** proximity plus angle scoring avoids pixel-hunting, but can feel ambiguous when objects cluster. Mitigation: authored minimum spacing between interactables, and the angle weighting.

---

## 8. Player, camera, collision

### 8.1 Collision [DECIDED: D-43]
- Collision world built from `COL_*` meshes at zone load: **three.js Octree** (padded-bounds subclass, §23). three-mesh-bvh and Rapier were not needed.
- Our movement code: floating capsule with sub-stepped horizontal push-out, ground rays for step-up/slope/snap; no tunnelling (sub-steps ≤ radius × 0.5). *(Revised after Stage 2; was a capsule push-out + step-up probe.)*
- Triggers: box tests against `TRIG_*` volumes.

### 8.2 Player controller
- Input action map (rebindable): move, look, run, interact, lantern, echo, dodge, strike, heavy strike, journal, board, pause.
- Camera-relative input; the traveller **moves along their facing**, which turns toward the input, with speed dropping while facing away (`turnSlowdown`), so reversals pivot instead of skating. Acceleration and deceleration curves; walk is the default pace (exploration-first), run on Shift.
- Dodge: short burst with an invulnerability window and a stamina cost.
- **Movement noise level** (walk/run/strike) is published for the lake-dwellers' hearing.
- Tuning values live in one config object, adjustable live through a dev panel.

### 8.3 Camera rig
- Pivot (shoulder height) → yaw/pitch from the mouse (Pointer Lock) → spring arm with collision (**5 rays** around the arm, sized to the near plane) → camera. Runs **once per rendered frame**, not per simulation step, so mouse look stays responsive.
- **Context blends:** running widens the view (FOV and arm); a ceiling overhead switches to a lower, wider interior profile; designer `CAM_` volumes override it (Stage 3). The traveller fades when the camera is pressed within ~1.3 m.
- **Modes**, blended over 0.3–0.5 s: Explore, Inspect (object close-up, background dimmed), Dialogue (framed from a `CAM_` anchor), Combat (wider), Free-look (standing still).
- Settings: sensitivity, invert Y, FOV, camera shake on/off. *(Auto-recentre removed: with camera-relative movement it made the traveller circle. See §23.)*

---

## 9. NPCs, enemies, combat

### 9.1 NPCs
- **Content definition per NPC:** model, home, waypoint graph, an ordered list of **behaviour rules** `{ when: condition, do: state + params }` (first match wins: e.g. "after ending A: stand at the burial ground in mourning cloth"), conversation IDs, barks.
- **Brain:** a finite-state machine (Idle, Walk-route, Work-loop, Talk, React, Absent). Re-evaluates rules on `fact:changed`, otherwise ticks at 10 Hz.
- **Presence:** head look-at toward the traveller in range; stops walking when spoken to.
- No schedules or day/night (out of scope).

### 9.2 Enemies (lake-dwellers)
- FSM: Dormant → Listening → Approach → Telegraph → Attack → Recover → (Flee from lantern, small ones only).
- **Hearing-based perception:** react when the traveller's noise level, scaled by distance, crosses a threshold. No vision (they're eyeless), which keeps the AI simple and supports avoidance.
- Attack token: only one attacks at a time.
- Movement: direct steering in a small arena plus wall avoidance via collision queries. No navmesh.

### 9.3 Combat
- Staff strike data: `{ clip, activeFrom, activeTo, reach, arcDegrees, damage, staminaCost }`. Hits are an arc test during the active window.
- Stamina with regeneration delay; dodge invulnerability window; hit-stop (a brief time-scale dip) and a camera nudge.
- Difficulty: Story (enemies don't pursue; the encounter is skippable) / Normal / Hard (telegraph length and damage multipliers).

---

## 10. Dialogue

- **Conversations are typed data** (stack doc §5): nodes, lines, choices with `if` conditions, `present` (clue presentation), `effects` (set facts, trust ±, share clue, end).
- **Runner:** steps through nodes, evaluates conditions with the shared evaluator, applies effects through the facts store, and drives the dialogue camera mode and UI.
- **Share or withhold:** a "tell" choice appears when the player holds a relevant conclusion; the effect sets `shared.<clue>.<npc>`.
- **Barks:** a small table `{ npc, when, line, cooldown }`, triggered by proximity or events.
- **Validation test:** every referenced fact, clue, NPC and node exists; every node is reachable; no choice leads nowhere.

**Would change if:** dialogue exceeds about 10k words or becomes deeply branching → evaluate Ink (migration is mechanical: conversations are self-contained).

---

## 11. Investigation, quests, endings

- **Clues** `{ id, type: object|document|observation|echo|testimony, title, text, tags, thumbnail }`. Found → `clue.<id> = true` plus the `clue:found` event.
- **Conclusions** `{ id, requires: [clueIds] (2–3), text, setsFact, wrongPairs?, plausibleButWrong? }`. The evidence board UI sends `connectClues(ids)`; the game core matches them against definitions.
- **Contradictions:** a dialogue `present` choice that references a testimony and a contradicting clue.
- **Quests:** `{ id, question, stages: [{ when: condition, journalText }] }`. The current stage is derived.
- **Endings:** `{ id, requires: condition, action: interactableId, modifiers: [{ when, epilogueVariant }] }`.
  - The Unfinished Funeral uses `{ count: [name clues], atLeast: 3 }` and `{ any: [custodian support, elder support] }`, with 6 names for the full outcome.
  - **Leave** has `requires: true` and is always available. Its action is the road-exit trigger, with a confirmation.
- **Post-ending world state:** `ending.chosen` plus related facts. Zone objects with a `VARIANT=` property and NPC behaviour rules display it.

---

## 12. Echo, strain, lantern

- **Echo site:** `ECHO_<id>` anchor plus a hidden tableau collection (posed figure meshes reusing NPC base meshes) plus content `{ id, requiresRelic, clues, audioFragment }`. Activation: hold Q ~1 s → the tableau fades in with the Echo material, the audio fragment plays, the player can walk among the figures, and inspecting a figure records its clue.
- **Strain:** a number 0–100; rises per use, decays over time. Its effects are **render- and UI-only**: post-pass distortion, an audio filter, and a UI shimmer on journal text or names. **The strain module has no write access to facts or clues**, which enforces the approved rule that information is never lost.
- **Lantern:** a player-attached spotlight; when raised, it moves close to the faced surface. `RAKE` materials blend in hidden detail by light angle and distance. A "notice" fires once the reveal is strong enough on a surface in focus.

---

## 13. Save / load

- **Snapshot:** `{ version, savedAt, zoneId, player: { position, rotation, health, stamina }, facts }`. Everything else is derived. A dedicated `world.*` fact namespace covers removed or opened objects.
- **Slots:** one autosave (zone change, major discoveries, before ending actions) plus 3 manual slots. Not allowed during combat or dialogue.
- **Storage:** `localStorage` (snapshots are small: tens of KB at most).
- **Versioning and compatibility [APPROVED requirement 2026-12-26]:** see §13.1.
- **Export/import** as a JSON file.
- **Load position safety:** if the saved position is invalid after a level change, use the nearest `SPAWN_` point.

### 13.1 Save format versioning and compatibility

**Envelope:**
```
{ format: "aethra-save", schemaVersion: 7, build: "<git hash>", savedAt, zoneId,
  checksum, data: { player, facts } }
```

**On load, in order:**
1. **Parse and check integrity.** Wrong `format` or a checksum mismatch → "This save is damaged" (§22.6). The file is never overwritten.
2. **Migrate.** Apply migrations `v(n) → v(n+1)` one at a time up to the current schema. Migrations are small pure functions, each unit-tested with a stored fixture save from that version.
   - **Fact renames** are declared in a rename table (`old key → new key`), so routine content refactors don't need hand-written migrations.
3. **Validate** the migrated facts against the typed fact registry:
   - Unknown keys (content removed): dropped, with a dev warning listing them.
   - Wrong type or out-of-range values: reset to the fact's default, with a dev warning.
   - Missing keys (new content): take their defaults.
4. **Check the position:** if the saved zone or position is no longer valid, place the player at the zone's default `SPAWN_`.

**Clear incompatibility and recovery strategy:**
- A save **newer** than the game (opened in an older build): refuse; explain; never modify it.
- A save older than the **oldest supported schema**: refuse with a clear message, offer to **export** it (kept, not deleted) and start a new game. In dev builds, a "load anyway (best effort)" option runs validation (step 3) without migrations, for testing.
- **During development**, we may declare a **breaking schema bump** instead of writing a migration, when the content has changed too much to map. The bump raises the oldest supported version, and the incompatibility path above handles old saves. The decision is recorded in a changelog in `save.ts`.
- **No silent corruption:** saving writes the new snapshot first and only then replaces the old one. The previous autosave is kept as a backup slot, so a failed or interrupted write can always fall back.

**Tests:** each supported schema version has a fixture save that must load and migrate correctly. A round-trip test (save → load → save) must produce identical data.

---

## 14. UI

- React DOM overlay; plain CSS with variables (no UI kit).
- Panels: title (with content note), loading, HUD (prompt, notifications, stamina/health in danger only, strain only when relevant), inspect overlay, document reader, dialogue, journal (Questions / Clues / People / Places / Discoveries), evidence board, pause, settings, save/load, credits (asset attributions).
- **Pointer Lock** while exploring; released when any panel opens; the game pauses under full-screen panels.
- Accessibility built into the components: keyboard navigation everywhere, focus management, scalable text, high contrast, dyslexia-friendly font option, subtitle styling.

---

## 15. Audio

> **Built as D-56 (2026-12-27): see `AUDIO_PIPELINE.md`.** Differences from the plan below: native Web Audio instead of three.js `PositionalAudio` (PannerNodes, listener copied from the camera); ambience and music **streamed** via `<audio>` elements with crossfaded wraps; UI shares the SFX bus; music cues are explore / tension / sanctuary (more states as content needs them); dialogue ducking not built yet; MP3 for universal support instead of Opus + AAC.

- three.js `AudioListener` on the camera; `PositionalAudio` for sources in the world.
- Buses: master / music / ambience / SFX / UI. Ducking during dialogue.
- Ambience zones from `TRIG_` volumes, with crossfades; footsteps by surface (custom property on `COL_*` meshes: `surface=snow|wood|stone|ice`).
- Music states: explore / unease / sanctuary / danger / revelation, crossfaded by facts and combat state.
- Audio context resumed on the first user gesture ("Click to begin").

---

## 16. Asset pipeline

> **Regions (D-55):** every asset folder is split `shared/` vs `<region>/` (`nythvale`, `verdant_reach`, `ashen_peaks`, `thalassar`, `solmere`). Zones declare `region` in `zones.ts`; looks (`zones.look`), surfaces, building kits, vegetation and soundscapes are per-region data on shared code. The Morhal benchmark sets *standards* (texel density, PBR rules, LOD/budgets, lighting pipeline, audio loudness), not the look of other regions. Existing textures in `public/assets/textures/` are the shared library; region-specific sets go in `textures/<region>/`.

```
Sources (asset-src/)                    Processed (public/assets/)
.blend levels, characters, props  ──▶  Blender export (GLB, +extras)
                                        │
                                        ▼
                                  tools/optimize (glTF-Transform):
                                  prune, dedup, weld, resize textures,
                                  KTX2 (ETC1S colour / UASTC normals),
                                  meshopt geometry compression
                                        │
                                        ▼
                                  public/assets/models/*.glb
.wav audio ──ffmpeg──▶ .ogg (+ .m4a fallback) ──▶ public/assets/audio/
                                  tools/report: triangles, materials,
                                  texture MB per GLB vs. budget → warn/fail
```

- **Lightmaps** baked in Blender (second UV set), exported as textures and assigned at bind time.
- **Characters** share one humanoid skeleton; animations retargeted in Blender; clips stored in one GLB, loaded once.
- **Manifest:** a generated list of per-zone files and sizes for preloading and the loading bar.
- **License ledger:** a row per asset in `ASSET_CREDITS.md` before it enters `public/`. Credits screen generated from it.
- **Repository:** assets committed directly (D-04); files kept under 50 MB.

**Trade-offs:** KTX2 encoding is slow to run and adds a tool step, but saves most of the GPU memory and download size. It's worth it given 8 GB-class laptops.

---

## 17. Performance architecture

Full detail in `PERFORMANCE_STRATEGY.md`. Architectural hooks:
- **Quality tiers** (Low/Medium/High) in settings, controlling render scale, shadows, effects, snow density, anisotropy and animation throttling.
- **Budgets checked by tooling** (asset report) and by a dev overlay (`renderer.info`: draw calls, triangles, textures, geometries; frame time).
- **Zero per-frame allocation** in hot paths (reused vectors).
- **Throttled systems:** NPC brains 10 Hz, interaction 15 Hz, distant animation mixers at reduced rate, event-driven narrative systems.
- **Disposal discipline:** zone unload traverses and disposes geometries, materials and textures not shared with persistent objects. A dev check compares `renderer.info.memory` before and after a zone round-trip.

---

## 18. Testing approach

| Layer | What | How | When |
|---|---|---|---|
| **Logic unit tests** | Condition evaluator, facts store, conclusion matching, ending requirements (incl. six-name thresholds), strain rules, combat math, save migrations | Vitest, plain TS, no browser | From the start; on every change |
| **Content validation tests** | Every condition references declared facts; every clue/conclusion/NPC/node referenced exists; no unreachable dialogue nodes; every required conclusion has ≥ 2 clue routes | Vitest over `content/` | From the first content |
| **Narrative path tests** | Scripted "playthroughs" at the facts level: reach each of the 4 endings; confirm no soft-locks (key items and conclusions are always obtainable); confirm strain never touches facts | Vitest; simulated interactions, no rendering | Once the endings exist |
| **Level binding tests** | Every `INT_/TRIG_/ECHO_/NPC_` object in the GLBs matches content, and vice versa | Node script reading the GLB with three's `GLTFLoader` or glTF-Transform; run in CI | After the greybox |
| **Asset budget checks** | Triangles, materials, texture size per GLB and per zone | `tools/report`; fails CI on hard-cap violations | Pipeline v1 |
| **Save compatibility** | Old sample saves load after changes | Stored fixtures plus migration tests | Once saves exist |
| **Performance checks** | FPS, frame time, draw calls in fixed camera views; 20-minute sustained session | Manual checklist on the reference machine, recorded per milestone | Each milestone gate |
| **Playtests** | Exploration enjoyment, mystery clarity, ending spread, time-budget split | Observed sessions, short survey; optional local session log (no network) | Greybox and slice gates |
| **Browser smoke test** | Boots, reaches the title screen, loads a zone, no console errors | Playwright | After the slice (deferred) |

**Not planned:** visual regression tests and unit tests of rendering code. These are high-maintenance and low-value for a small project. Rendering is checked by eye and by performance checks.

---

## 19. Folder structure

```
the-forgotten-gods/
├── docs/                      # Design docs, decision register, ADRs
├── asset-src/                 # .blend, raw audio (committed; < 50 MB each)
│   └── licenses/              # Saved license copies
├── public/assets/             # Processed runtime assets (GLB, KTX2, OGG)
├── tools/                     # optimize, report, level-binding check, audio convert
├── src/
│   ├── main.tsx               # Boot: create Game (outside React), then mount React UI with GameApi
│   ├── engine/                # three.js-facing, genre-agnostic
│   │   ├── renderer.ts        # Renderer, quality tiers, post pass
│   │   ├── loop.ts            # Frame loop, clamped dt, pause
│   │   ├── input.ts           # Action map, pointer lock
│   │   ├── assets.ts          # Loaders (GLTF, KTX2, meshopt), cache, manifest
│   │   ├── zones.ts           # Load, bind, dispose zones; asset cache refcounts
│   │   ├── disposer.ts        # Track-as-you-allocate resource/subscription owner
│   │   ├── collision.ts       # Octree/BVH, capsule movement, queries, triggers
│   │   ├── animation.ts       # Mixers, simple state machines
│   │   ├── audio.ts           # Listener, buses, ambience
│   │   └── materials/         # Echo, raking-light, water shaders
│   ├── game/                  # Morhal-specific logic (plain TS, no React)
│   │   ├── runtime.ts         # Game: services, ordered systems, lifecycle, mode machine
│   │   ├── facts.ts           # Store, typed keys, snapshot/restore
│   │   ├── conditions.ts      # Evaluator
│   │   ├── events.ts          # Event bus
│   │   ├── player.ts · camera.ts · interaction.ts
│   │   ├── investigation.ts   # Clues, conclusions, contradictions
│   │   ├── quests.ts · endings.ts
│   │   ├── dialogue.ts        # Runner
│   │   ├── npcs.ts · enemies.ts · combat.ts
│   │   ├── echo.ts · strain.ts · lantern.ts
│   │   └── save.ts            # Slots, versions, migrations
│   ├── content/               # Data (typed TS)
│   │   ├── clues.ts · conclusions.ts · quests.ts · endings.ts
│   │   ├── interactables.ts · triggers.ts · echoes.ts
│   │   ├── npcs.ts · conversations/ · barks.ts
│   │   └── zones.ts
│   └── ui/                    # React components and CSS
│       ├── App.tsx · hud/ · journal/ · board/ · dialogue/ · menus/ · theme.css
│       ├── api.ts             # GameApi: read-only stores + send(command), the only bridge
│       └── bind.ts            # useSyncExternalStore helpers
└── tests/                     # Or co-located *.test.ts
```

**Responsibilities in one line each:** `engine/` knows three.js and the browser, not Morhal. `game/` knows Morhal's rules, not React and (mostly) not three.js internals. `content/` is data only. `ui/` is React only, reading stores and sending intents.

Files are kept few and flat until one grows too large to read comfortably.

---

## 20. Known ceilings (deliberate simplifications)

| Simplification | Ceiling | Upgrade path |
|---|---|---|
| No physics engine | Real dynamic objects (pushable, throwable, ragdolls) | Add Rapier for those objects only |
| Octree collision | Large or high-poly collision meshes | three-mesh-bvh |
| Waypoints | Chasing over complex terrain | Navmesh (recast-navigation-js) |
| Typed TS dialogue | Large, deeply branching scripts or a non-programmer writer | Ink |
| Flat facts | Thousands of facts | Typed per-entity records |
| localStorage | ~5 MB, synchronous | IndexedDB |
| One zone in memory | Seamless large areas | Streaming cells (not planned) |
| WebGL2 | New GPU features | WebGPU when stable in three.js |

---

## 21. Review checklist (what needs your decision)

| # | Decision | Recommendation |
|---|---|---|
| A-1 | Rendering approach | **APPROVED**: plain three.js + React UI, conditional on §22 (runtime design) |
| A-2 | Blender as level editor with naming conventions | Yes |
| A-3 | Collision without a physics engine, decided by spike | Octree → BVH → Rapier only if needed |
| A-5 | Dialogue | Typed TS data; Ink deferred |
| A-6 | Baked lighting as the core lighting approach | Yes |
| A-7 | Testing approach (§18) | As listed; Playwright deferred |
| A-8 | Reference hardware | **Open** until you verify your Mac's model; budgets set conservatively meanwhile |
| A-9 – A-11 | Fixed step, fight reset, dev workflow | **APPROVED** (§22.2, §22.5, §22.7) |
| A-4 | World state / UI store | **APPROVED:** custom store for the UI; runtime independent (§22.4) |

---

## 22. Runtime design (the conditions for approving A-1)

**Status: APPROVED** (2026-12-26). You approved all of §22.0–22.7, with four extra requirements now built in: the fixed-timestep catch-up limit (§22.2), cleanup beyond three.js (§22.1), save versioning (§13.1) and level validation (§4.4).

Guiding rule, in your words: **React must not become the game engine, and three.js must not become a collection of disconnected scripts.** This section defines the game runtime that sits between them.

### 22.0 The game runtime: one owner, ordered systems, no loose scripts

**One `Game` object** is created at boot, in `main.ts`, **outside React**. It owns every engine service and game system. React receives a narrow interface to it (§22.4), never the object itself.

```
Game (runtime root, one instance)
├── services:  renderer · loop · input · assets (cache) · audio · collision · zones · facts · events · save
└── systems (fixed order, see §5):
    player → collision → npcs → enemies → interaction → triggers →
    echo/strain/lantern → camera → animation → audio → render
```

**Every system implements one small lifecycle contract:**

| Hook | Called when | Typical use |
|---|---|---|
| `init(ctx)` | Once at boot | Receive services, subscribe to events |
| `enterZone(zone)` | After a zone is loaded and bound | Register the zone's interactables, NPCs, triggers |
| `update(step)` | Every simulation step (see §22.2) | Do the work |
| `exitZone(zone)` | Before a zone is unloaded | Unregister, stop sounds, drop references |
| `dispose()` | On shutdown (and dev reload) | Release everything |

Services are **passed in explicitly** through `ctx`. There are no module-level singletons and no hidden globals.

**What prevents "disconnected scripts":**
- Objects in the GLB **do not get their own `update()` methods**. The zone binder turns each named object (`INT_`, `TRIG_`, `NPC_`, `ECHO_`…) into an **entry in a system's registry**. The system iterates its registry each step. All behaviour for a kind of thing lives in one place, with one update order.
- **Game mode** (explore / inspect / read / dialogue / board / combat / paused / loading) is one state machine in the runtime. It decides which systems update. For example, in dialogue mode the player controller and enemies are frozen while the camera and animation keep running.
- Systems talk through **facts and events only**, never by reaching into each other.

### 22.1 Loading and unloading zones without leaks

**Ownership model.** Every GPU resource and every subscription has exactly one owner:

| Owner | Holds | Released when |
|---|---|---|
| **Asset cache** (shared) | Parsed GLBs: geometries, textures, base materials, animation clips. **Reference-counted per file** | Count reaches 0, unless marked persistent |
| **Persistent set** | Traveller, shared humanoid skeleton and animations, lantern, UI-related textures | Never during play |
| **Zone** | Everything created for *this* visit: cloned scene graph, cloned or modified materials, instanced-mesh buffers, generated geometry, lightmap assignments, collision structure, positional audio sources, event subscriptions | On zone unload |

**Load sequence (all or nothing):**
1. Look up the zone's file list in the **asset manifest**.
2. Acquire each file from the cache (`refcount++`); download and parse what isn't cached. Progress goes to the loading screen.
3. **Clone** the scene for this visit (`SkeletonUtils.clone` for skinned meshes). Clones share geometry and textures with the cache.
4. Materials are cloned **only** when the zone modifies them (lightmaps, raking-light, variants). Each clone is **tracked by the zone**.
5. Build the collision structure from `COL_*` meshes.
6. Bind: the zone binder registers objects with systems and checks them against content.
7. Warm up shaders (§22.6).
8. Apply world state from facts (§22.5).
9. Call `enterZone` on all systems, then fade in.

If **any required step fails**, everything acquired so far is released and the zone is never shown half-loaded (§22.6).

**Unload sequence:**
1. `exitZone` on all systems, in reverse order: unregister, stop audio, despawn NPCs and enemies.
2. Remove the zone root from the scene.
3. The zone's **disposer** runs: dispose tracked materials, geometries, render targets and textures it created; run every stored unsubscribe function; stop and disconnect audio nodes; drop the collision structure.
4. Release cache references (`refcount--`). At zero, the cache disposes geometries, materials and textures (and closes `ImageBitmap`s), unless the asset is persistent.

**The disposer pattern.** A zone owns one disposer object. Anything the zone creates or subscribes to is registered with it the moment it's created ("track as you allocate"). Unloading is then one call, not a hand-written list that drifts out of date.

**Cleanup covers every kind of resource, not just three.js [APPROVED requirement 2026-12-26]:**

| Resource | Owned by | Released by |
|---|---|---|
| Geometries, materials, textures, render targets | Cache (shared) or zone (created per visit) | Reference count → `dispose()`; zone disposer for its own |
| `ImageBitmap`s, object URLs | Cache / zone | `close()`, `URL.revokeObjectURL()` |
| Event-bus subscriptions | Zone or system | Stored unsubscribe functions, run by the disposer |
| DOM / window listeners (resize, keyboard, visibility, pointer lock) | Runtime services (app-level) or zone (rare) | `removeEventListener`, or one `AbortController` signal per owner, aborted on dispose |
| Timers | **Runtime scheduler** (game-time, §22.2); zone-scoped timers cancelled on exit | Scheduler drops all timers owned by the zone |
| Audio: positional sources, loops, gain nodes | Zone | `stop()` + `disconnect()` by the disposer |
| Audio buffers (decoded sounds) | **Cache, reference-counted** like other assets | Released at count 0 |
| Animation mixers and actions | Zone (per character instance) | `stopAllAction()`, `uncacheRoot()` on the character, then drop the mixer |
| Animation clips | Cache (shared; persistent for the humanoid set) | Reference count |
| Collision structures (Octree/BVH), waypoint graphs, registries | Zone | Dropped; systems clear their zone entries in `exitZone` |
| In-flight downloads | Zone load operation | One `AbortController` per load; aborted if the transition is cancelled |
| Pending async work (promises resolving after unload) | Zone | Each zone visit has a **generation number**; results tagged with an old generation are ignored |
| Decoder workers (KTX2, meshopt) | Runtime (app-level, persistent) | Only on full shutdown |

**Shared assets use reference counting.** The cache counts references per file, and that count covers every asset type in the file: geometry, textures, clips and audio buffers. Persistent assets are pinned and never released during play.

**Dev-time guards:**
- Registering anything with a zone **after** its `exitZone` has started throws in dev builds, which catches late callbacks.
- After unload, the disposer reports what it released, by type. The round-trip check (below) compares the totals.

**Preloading.** Near a transition, the next zone's files are acquired by a *preload handle*. If the player walks away, the handle is released after a timeout. If they transition, the handle passes to the new zone. Either way the reference counts stay correct.

**How leaks are caught:**
- **Dev overlay** shows `renderer.info.memory` (geometries, textures) and `renderer.info.programs.length`.
- A **dev "round-trip" command** loads and unloads each zone 5 times. The counts must return to the persistent baseline; any growth fails the check.
- JS-side leaks (detached objects, listeners): a Chrome heap snapshot comparison before and after round trips, at each milestone.
- Later: the round-trip runs headless in the Playwright smoke test.

### 22.2 Player movement, camera, collision, interaction

**Fixed simulation step [APPROVED 2026-12-26].** Simulation (movement, collision, AI, combat, timers) runs at **60 Hz regardless of rendering frequency**. Rendering runs at the display rate.

```
each animation frame:
  frameTime   = now - lastFrame                (wall clock)
  accumulator += min(frameTime, MAX_FRAME_TIME)   MAX_FRAME_TIME = 0.25 s
  steps = 0
  while accumulator >= STEP and steps < MAX_STEPS:  STEP = 1/60 s, MAX_STEPS = 5
      simulate(STEP); accumulator -= STEP; steps++
  if steps == MAX_STEPS and accumulator >= STEP:
      accumulator = 0          # drop the backlog: the game briefly slows, never spirals
      dev: count a "catch-up limit hit" in the overlay
  alpha = accumulator / STEP
  render(alpha)                # interpolate visible transforms
```

- **Maximum catch-up:** at most 5 steps (≈ 83 ms of game time) per rendered frame. After a temporary freeze (garbage collection, a slow disk, a blocked main thread), the backlog is **discarded** rather than replayed. The world pauses for a moment instead of entering a "spiral of death" where catching up causes more lag.
- **Hidden tab / pause:** the loop stops on `visibilitychange` and when the game is paused. On resume, `lastFrame` and the accumulator are reset, so no backlog builds up.
- **Interpolation [RECOMMENDED]:** the player, camera and moving NPCs and enemies keep their previous and current transforms; rendering blends them by `alpha`. Without this, a 60 Hz simulation shown on a 120 Hz display visibly judders, which would undermine the movement feel we're testing. It is cheap: only a handful of objects move.
- **Game-time timers:** every in-game delay (cooldowns, dialogue pauses, strain decay) counts simulation steps through the runtime's scheduler, never `setTimeout`. Timers then pause with the game, stay deterministic in tests, and are owned by a zone or the runtime (§22.1).
- **Why fixed steps:** collision behaves identically at 30, 60 or 120 fps, tunnelling is easier to rule out, and simulation logic can be tested deterministically in Vitest.

**Per step, in order:**

| Stage | What happens |
|---|---|
| Input | Raw keyboard and mouse events are collected between frames and turned into **actions** (`move`, `run`, `interact`…). Mouse movement accumulates while pointer lock is active. Input is ignored when a UI panel has focus |
| Intent | The controller turns actions into desired velocity, relative to the camera's yaw: acceleration and deceleration curves, walk by default, run on hold |
| Collision | *(Revised after the Stage 2 test; see TECH_TEST_RESULTS.md.)* **Floating capsule:** the collision capsule starts `stepHeight` (0.35 m) above the feet, so steps and uneven ground never touch it. A **5-ray downward footprint** places the feet on the ground. Horizontal movement is **sub-stepped** (≤ radius × 0.5 per sub-step) with push-out along horizontal contact normals; ceilings push down. **Slope limit** (38°) comes from the ground-ray normal: steeper ground undoes the horizontal move. **Ground snap** reaches 0.45 m down while grounded. |
| Commit | Final position written to the traveller's transform; facing turns toward movement direction; speed and grounded state passed to animation; **noise level** published for the lake-dwellers |
| Camera | *(Runs per rendered frame, after the step loop; revised in Stage 2.)* Yaw and pitch from accumulated mouse delta (pitch clamped) → pivot at shoulder height → spring arm toward the desired distance → **5 rays** from pivot toward the camera; the arm shortens instantly on a hit and eases back out smoothly. Context and mode blends (run / interior / explore / inspect / dialogue / combat) are applied last |
| Interaction | At ~15 Hz: candidates = registry entries within ~3 m whose `when` condition holds → score by angle to camera forward and distance → line-of-sight ray → **hysteresis** (a new target must beat the current one by a margin) so the prompt doesn't flicker between two close objects → the prompt is published to the UI **only when the focused target changes** |

### 22.3 Animation and updates without per-frame React renders

- **React is not in the loop.** The loop belongs to `Game` (one `requestAnimationFrame`). React renders only when a UI store it subscribes to changes.
- **Animation system:** each character has a small animation controller (a state machine over clips, cross-fades, one-shot overlays). Locomotion blend weights come from speed. **Timed windows** (staff strike hit frames, footstep sounds) are read from clip time, not from React or timers. Off-screen or distant mixers update at reduced rate.
- **What reaches React, and how often:**

| Kind of change | Example | Publishing rule |
|---|---|---|
| Discrete | Prompt target, clue found, dialogue line, mode change | Published immediately, once per change |
| Continuous | Stamina, health, strain | **Throttled** to ≤ 10 Hz **and** only when the rounded value changes; CSS transitions smooth the display |
| Never published | Positions, camera, animation weights, per-frame timings | Stays in the runtime (the dev overlay reads them directly, outside React, through its own throttled DOM updates) |

- **Verification:** a dev counter of UI store notifications per second and React Profiler checks at milestones. During plain walking with no UI open, the target is **zero React renders per second**.

### 22.4 Communication between the game world and the React UI

The **GameApi** is the only surface React sees:

```
GameApi
├── stores (read-only, subscribe via useSyncExternalStore)
│   ├── hud:      { mode, prompt, notifications[], stamina, health, strain, … }  (presentation state)
│   ├── facts:    narrative state (journal, board and quests derive from it)
│   ├── dialogue: { speaker, line, choices[] } | null
│   ├── loading:  { phase, progress, error? }
│   └── settings
└── send(command)          (typed commands, e.g.)
    connectClues(ids) · chooseOption(i) · presentClue(id) · openPanel(name) · closePanel()
    saveTo(slot) · loadFrom(slot) · setSetting(key, value) · startNewGame() · quitToTitle()
```

- **State management [APPROVED 2026-12-26]:** the UI side starts with a **small custom store**. Zustand stays an option if UI complexity justifies it.
- **The runtime doesn't depend on that choice.** `GameApi` stores expose only a minimal protocol, `subscribe(listener) → unsubscribe` and `getSnapshot()`, which React's `useSyncExternalStore` consumes directly. Only `ui/bind.ts` knows how the UI subscribes. Switching to Zustand later would change that file and the UI-only stores, never `game/` or `engine/`.
- **Store snapshots are immutable.** A change produces a new object, so React's change detection is a cheap reference comparison.
- **Commands are queued** and processed at the start of the next simulation step. UI actions can never run in the middle of a step, which keeps the update order deterministic.
- **Input ownership:** when a panel opens, the runtime switches mode, releases pointer lock, and the input system stops treating keys as game actions. Closing the panel reverses this.
- **DOM ownership:** React renders the page layout, including an empty container. The runtime creates the `<canvas>` and inserts it into that container. React never re-renders the canvas.
- **Lifecycle:** because `Game` is created in `main.ts`, React's development-mode double-mounting (StrictMode) can't create two games or two loops. React gets the `GameApi` through context.

### 22.5 Saving and restoring world state across zones

**One rule: anything that must persist is a fact.** Facts live in memory across zone changes and are what saves store.

| State | Where it lives | On leaving and re-entering a zone |
|---|---|---|
| Narrative (clues, conclusions, trust, shared, endings) | Facts | Persists |
| World changes (door opened, gate closed, object taken, mark-stone set) | Facts under `world.<zone>.<object>.*`, written **when the change happens** | Re-applied by the binder on entry |
| Ending-dependent variants (lit windows, carved names) | Facts + `VARIANT=` properties | Re-applied on entry |
| NPC placement and behaviour | **Derived** from facts by behaviour rules | Recomputed; not saved |
| Enemy health and positions mid-encounter | Transient | **Reset on zone exit (deliberate)**: an interrupted encounter restarts; a won encounter is a fact |
| Player | Health and stamina persist across zones; position comes from the `SPAWN_` linked to the transition used | — |

**Loading a save reuses the zone-transition path:** dispose the current zone → restore the facts snapshot → load the saved zone → apply world facts → place the player at the saved position (or the nearest `SPAWN_` if invalid). With one code path for "enter a zone with a given set of facts", transitions and loads can't drift apart.

### 22.6 Loading screens, asset failures, performance monitoring

**Loading screen** (React, driven by the `loading` store):
- Phases: *downloading* (bytes against manifest sizes) → *preparing* (parse, decode KTX2 and meshopt) → *compiling shaders* → *placing the world* (bind and apply facts).
- Shader warm-up uses `renderer.compileAsync` where available (which uses the browser's parallel shader compilation extension), otherwise `compile`. This avoids stutter the first time something comes into view. *(Verify the current API in the three.js version we pin.)*
- Shows a short in-world text (lore snippet or hint) and the content note on first launch.

**Startup checks:** WebGL2 available? KTX2/meshopt decoders loaded? Storage writable? Each failure gets a **plain-language message** instead of a blank canvas.

**Failure handling:**

| Failure | Response |
|---|---|
| Required asset fails to download | Retry twice with backoff → error screen with **Retry** and **Back to title**. The zone never appears half-loaded; everything acquired so far is released |
| Optional asset fails (decor sound, ambience loop) | Continue without it; log a warning |
| Content and level mismatch (e.g. `INT_` without data) | Level validation (§4.4): **dev** error panel plus disabled, marked object; **CI** fails; **release** skips and logs |
| WebGL context lost | Pause and show a message. On restore, rebuild the renderer resources by **reloading the current zone with current facts** (the same path as §22.5) |
| Storage full or blocked (e.g. some private-browsing modes) | Warn; offer **save export** to a file |
| Corrupt, too-new or unsupported-old save | Per §13.1: refuse with a clear message; never overwrite it; offer export, the backup autosave and the other slots |

**Performance monitoring:**
- **Dev overlay** (outside React, throttled): fps, frame time average and p95, simulation steps per frame, draw calls, triangles, geometries, textures, shader programs, JS heap (Chrome), UI notifications per second.
- **Automatic quality adjustment** (release builds): rolling frame time; if p95 stays over budget for ~5 s, lower the render scale by one step, and raise it after a long stretch under budget. Hysteresis prevents flip-flopping. A user-chosen quality setting always wins.
- **Per-zone summary** logged in dev on exit (average and p95 frame time, peak draw calls), for the milestone performance checklist.

### 22.7 Development workflow and live reloading (correcting v0.2)

Earlier docs said plain three.js "loses live reload". **That overstated it.** Live reloading is available; only the in-memory scene resets, which is manageable:

| What changes | How it reloads |
|---|---|
| React UI components | Vite hot module replacement (HMR); UI state preserved |
| `content/` data (clues, dialogue, endings) | HMR: the module is swapped and the affected registries rebuilt in place. Edit a line of dialogue, see it on the next interaction |
| Runtime and system code | Full page reload with **dev resume**: before reloading, the runtime writes a snapshot (facts, zone, player position, camera) to `sessionStorage` and restores it on boot. You land where you were |
| **GLB levels and models** | **Dev-only GLB live reload:** a small Vite dev-server hook watches `public/assets/` and notifies the page. The runtime runs a zone transition for the **current** zone, keeping the current facts and player position. Blender export → optimise script → back in the game in seconds |
| Movement and camera tuning | Live through a dev tuning panel (lil-gui); values copied back into config when settled |

All of this is dev-only and stripped from release builds.

### 22.8 Responsibilities at a glance

| Concern | Owner |
|---|---|
| Frame loop, update order, game mode | `Game` runtime (`game/runtime.ts`) |
| GPU resources, loading, disposal | Asset cache + zone manager + per-zone disposer (`engine/`) |
| World behaviour | Systems iterating registries filled by the zone binder |
| Narrative truth and persistence | Facts store (+ save) |
| UI | React, reading `GameApi` stores and sending commands |
| Bridge | `GameApi` (`ui/api.ts`): the only crossing point |

---

## 23. Changes from the Stage 2 test (v0.2 → v0.3)

Everything else in v0.2 stands as approved. The evidence for each item is in `TECH_TEST_RESULTS.md`.

### 23.1 Changed design

| # | Area | v0.2 said | Now | Why |
|---|---|---|---|---|
| 1 | Collision | Octree or BVH **[INVESTIGATE]** | **Octree, decided** (D-43), via a subclass that pads the max bounds | A three.js bug: rays missed surfaces on the Octree's max bounds |
| 2 | Controller | Capsule push-out + step-up probe | **Floating capsule** + 5 ground rays (D-44) | The step-up retry failed on step faces; the floating capsule passed every test |
| 3 | Movement | Turn toward movement | **Move along facing**, with turn slowdown and momentum | Feel pass: movement felt weightless |
| 4 | Camera collision | Sphere cast | **5 rays** sized to the near plane | The Octree has no sphere cast; 5 rays cover the near plane |
| 5 | Camera timing | In the per-step table | **Per rendered frame** | Mouse look must not wait for simulation steps |
| 6 | Camera behaviour | Modes only; auto-recentre option | **Plus** run widening, a ceiling-triggered interior profile and close-camera fade; **auto-recentre removed** | Feel pass |
| 7 | Character | GLB character with mixer | **`Figure` interface**: a GLB character (CC0 stand-in) or the greybox mannequin fallback. Lean lives in `PlayerSystem`, so every figure gets it | Asset failures must not leave the player invisible (§22.6) |
| 8 | Toolchain | Blender as level editor (GUI) | **Plus headless Blender scripts** in `tools/` (Python) for asset processing; the first is `trim_character.py` | Repeatable asset steps without manual export |

### 23.2 Additions not in v0.2

- **Dev tools** in `src/dev/` (lil-gui tuning, perf overlay as plain DOM), loaded by dynamic import only in dev builds; verified absent from the production bundle.
- The **loop records CPU ms per frame**, and a **dev-only `window.__aethra` handle** is used for automated browser checks.
- `Zone` now carries its **collision world, spawn, spawn facing and fog**.

### 23.3 Specified in v0.2 but not built yet (Stage 3 and later)

| Item | v0.2 section | Planned stage |
|---|---|---|
| GLB zone loading + `COL_`/`INT_`/… name and metadata validation | §4.4 | 3 (D-46) |
| Asset cache with refcounts (`assets.ts`, `zones.ts`) | §22.1 | 3 (only one runtime asset so far) |
| Merging static meshes per material | §17 | 3 (D-47) |
| `CAM_` camera volumes | §8.3 | 3 (D-47) |
| Heap-snapshot leak check | §22.1 | 3 (D-47) |
| Rebindable action map (input is raw keys today) | §8.2 | 3 |
| Facts store, conditions, events, saves (versioned), interaction | §6, §7, §13 | 3–4 |
| Quality tiers, KTX2/meshopt | §3, §16 | when real art arrives |

### 23.4 Known limits found in the test

- Obstacles under 0.35 m are always stepped over; low blockers must be taller, or invisible `COL_` walls.
- Rooms around 4 m across crowd the third-person camera; interiors meant for exploring should be **≥ 5–6 m** (level-design rule).
- Production JS is 811 kB raw / 215 kB gzip, mostly three.js. Acceptable; code-split if menus grow.
