# Tech Stack Evaluation (v0.2, requirements-driven)

**Version:** 0.2 (2026-12-26). This replaces v0.1, which recommended several libraries because they are common. This version starts from **what Morhal actually needs** and adds a library only where it clearly beats writing a small amount of code ourselves.

**Status tags:** **[APPROVED]** · **[APPROVED CANDIDATE]** (you're inclined, final sign-off with the architecture) · **[RECOMMENDED]** (awaiting review) · **[INVESTIGATE]** (decided by a spike) · **[NOT NEEDED NOW]**

---

## 0. Result in one table

| Concern | v0.1 said | v0.2 recommends | Status |
|---|---|---|---|
| Language | TypeScript | TypeScript (strict) | [RECOMMENDED] (the brief's preference) |
| Build | Vite | **Vite** | [APPROVED CANDIDATE] |
| Tests | Vitest | **Vitest** | [APPROVED CANDIDATE] |
| UI | React | **React** (DOM overlay: journal, board, dialogue, menus) | [APPROVED] (React + three.js) |
| 3D | React Three Fiber | **Plain three.js**, with React only for UI (see §2) | **[APPROVED]** 2026-12-26, conditional on architecture §22 |
| 3D helpers | drei | **None.** three.js's own addons cover what we need | [RECOMMENDED] |
| Collision | Rapier | **three.js `Octree` + `Capsule` addons**; `three-mesh-bvh` as fallback; **no physics engine** | [INVESTIGATE] (1–2 day spike) |
| State | Zustand | **Small custom facts store** + React's `useSyncExternalStore`; Zustand acceptable alternative | [RECOMMENDED] |
| Dialogue | Ink | **Typed TypeScript data** using the same condition system as the rest of the game; Ink deferred | [RECOMMENDED]; Ink [NOT NEEDED NOW] |
| Audio | three.js audio | three.js audio (Web Audio) | [RECOMMENDED] |
| Asset tooling | glTF-Transform | glTF-Transform CLI (dev-time only) | [RECOMMENDED] |

**Shipped runtime dependencies would be: `three`, `react`, `react-dom`.** Everything else is dev-time tooling (Vite, TypeScript, Vitest, glTF-Transform) or our own code.

---

## 1. Requirements this stack must meet

Derived from the GDD v0.2 and vertical slice v0.2. "Must" means the slice cannot ship without it.

### 1.1 Rendering and world
- **R1 (must):** render two small zones (outdoor village ~100 × 100 m; enclosed sanctuary) at the performance targets on integrated laptop graphics.
- **R2 (must):** levels are **authored in Blender** and loaded as GLB. Gameplay hooks (interactables, triggers, Echo sites, spawn points, collision meshes) come from **named objects and custom properties** inside the GLB.
- **R3 (must):** baked lighting, one shadow-casting light, fog, a colour-grading pass, a translucent Echo material, the lantern spotlight and raking-light reveal.
- **R4 (must):** skeletal animation for the traveller, 5 NPCs and one enemy type; posed (static) figures for Echo tableaux.
- **R5 (must):** load and unload zones cleanly, without leaking memory.

### 1.2 Collision and queries
- **C1 (must):** the traveller's capsule collides with static world geometry (walls, floors, terrain, furniture).
- **C2 (must):** walks up stairs and steps (~0.3 m), up slopes up to ~35°, and stays grounded going downhill.
- **C3 (must):** the camera doesn't clip through walls.
- **C4 (must):** line-of-sight checks for interaction focus.
- **C5 (must):** trigger volumes: zone entry, ambience areas, Echo sites, story triggers.
- **C6 (must):** NPCs walk authored routes and don't overlap the traveller.
- **C7 (must):** 2–3 enemies in one small arena: stay out of walls, staff strikes hit them, their attacks hit the traveller.
- **C8:** **no simulated dynamic objects.** Doors and sluice gates are animated, not physical. Nothing is stacked, thrown, knocked over or ragdolled.

### 1.3 State and narrative
- **S1 (must):** game systems (plain TypeScript) and the React UI share world state.
- **S2 (must):** the UI re-renders only when relevant state changes.
- **S3 (must):** state is serialisable for save/load, with versioning.
- **S4 (must):** conditions over state ("has clue X and trust ≥ 2") are used by quests, dialogue, interactables, NPC behaviour and **endings**, so they must be one shared system.
- **D1:** about 2,000 words of dialogue across 5 NPCs; short conversations.
- **D2 (must):** dialogue choices gated by conditions; choices cause effects (set fact, change trust, share a clue); a "present a clue" choice type.
- **D3:** the two of us (both comfortable in code) write and maintain it.

### 1.4 Everything else
- **A1:** positional sound, ambience zones, volume buses.
- **T1 (must):** automated tests for logic where bugs break the story: conditions, endings reachability, save/load, content validity.
- **P1:** we control the frame loop and allocations directly (performance on weak GPUs).

---

## 2. Rendering approach: plain three.js vs React Three Fiber

Both satisfy "React + three.js". The question is **where React stops**.

| | **A. Plain three.js + React UI overlay** | **B. React Three Fiber (React manages the 3D scene too)** |
|---|---|---|
| Scene source | GLB from Blender, plus code that binds behaviour to named objects | JSX components, often wrapping the same GLBs |
| Fit with R2 (Blender-authored levels) | **Natural:** the scene graph *is* the GLB | Possible, but much of R3F's value (declarative composition) goes unused when the level comes from Blender |
| Game loop (P1) | One loop we own: `update(dt)` then `render()` | R3F owns the loop; we hook in through `useFrame` callbacks |
| React pitfalls | None in the 3D layer | Must avoid per-frame React state; a common source of stutter |
| Disposal and loading (R5) | **We write it.** Small and well-defined: about 100 lines to traverse and dispose a zone, plus a loading manager | Automatic disposal on unmount; Suspense-based loading |
| Dependencies | `three` only | `three`, `@react-three/fiber`, usually `drei` and bindings |
| Using three.js docs and examples | Direct, copy-able | Must be translated into R3F idioms |
| Live reload while developing | UI and content hot-reload; code reload resumes where you were; dev GLB live reload (architecture §22.7). Only the in-memory scene resets | Good |
| Version churn | three.js only | three.js plus R3F (v9 stable, v10 WebGPU-first in beta at time of research) |

**Recommendation: A, plain three.js for the world, React for the interface.**

Why, against our requirements:
1. Our levels come from Blender (R2), so a declarative JSX scene adds little.
2. Our game logic is plain TypeScript by design. With A, there is exactly one boundary: a store the UI subscribes to.
3. One explicit loop makes performance on weak hardware easier to reason about (P1).
4. Fewer dependencies and less churn.

**What A costs us:** we write zone loading, disposal and a small "behaviour binding" layer ourselves, and build a small dev-only reload workflow (architecture §22.7). These are bounded, one-time costs.

**When B would be better:** if scenes were composed in code from many small parts, or if we wanted R3F's ecosystem (post-processing components, many drei helpers). Neither is true for the slice.

---

## 3. Collision: do we need Rapier?

**Short answer: probably not.** Requirement C8 says nothing is simulated. What we need is **collision and spatial queries** (C1–C7), not physics.

### 3.1 Options

| Option | What it gives | Cost | Fit |
|---|---|---|---|
| **three.js `Octree` + `Capsule` addons** (ship with three.js; used by the official first-person game example) | Capsule vs. triangle-mesh collision with push-out; ray and sphere queries | No new dependency. **Step-up (C2) and ground snapping are ours to write.** Performance depends on collision-mesh triangle count, which is fine for a small low-poly collision mesh | C1, C3, C4 ✔; C2 with our code; C5–C7 with simple math |
| **`three-mesh-bvh`** | Very fast triangle raycasts and shape casts (BVH); has a capsule character-movement example | One small, widely used dependency. Same step-up work | C1–C4 ✔, faster; also speeds up interaction raycasts. Fallback if the Octree is too slow or too jittery |
| **Rapier** (`@dimforge/rapier3d`, WASM) | Full physics engine: built-in kinematic character controller (steps, slopes, snapping), sensors, joints, dynamics | A WASM download on the order of a megabyte or more; a second world representation to keep in sync; the API surface is mostly unused for us | Everything ✔, but most of it is for requirements we don't have |
| Hand-rolled (AABBs only) | Minimal | Breaks on slopes and irregular shapes | ✘ for terrain and interiors |

### 3.2 How each requirement is met without a physics engine

| Req | Approach |
|---|---|
| C1 | Capsule vs. a **dedicated low-poly collision mesh** (`COL_*` objects in Blender, never the render mesh) |
| C2 | Small step-up probe (raise the capsule by the step height, test, settle); slope limit from the contact normal; downward snap probe |
| C3 | Sphere or ray cast from the camera pivot to the desired camera position; pull the camera in on hit |
| C4 | Ray cast against the collision mesh |
| C5 | **Authored trigger boxes** (`TRIG_*` empties) checked with simple box/point tests. A handful of boxes needs no engine |
| C6 | NPCs follow waypoints; a circle-vs-circle push-out against the traveller on the ground plane |
| C7 | Enemies: capsule vs. Octree for walls plus circle separation; staff hits = an **arc test** (distance + angle) during the strike's active frames; enemy hits the same way |

### 3.3 Recommendation [INVESTIGATE]

**Spike (1–2 days) before deciding:** a greybox with stairs, ramps, doorways, tight corridors, uneven terrain and furniture.
1. Try the **three.js Octree + Capsule** first (zero new dependencies).
2. If step handling, jitter or performance is poor, try **three-mesh-bvh**.
3. Choose Rapier **only** if both fail, or if the design later adds real physical simulation.

**Success criteria:** smooth movement on all test geometry; no tunnelling at running speed; collision cost < 1 ms per frame on the reference machine; less than about 300 lines of our own collision code.

---

## 4. World state: Zustand vs. a custom store

| | **Custom facts store + `useSyncExternalStore`** | **Zustand** |
|---|---|---|
| S1, plain-TS access | ✔ (it's our own module) | ✔ (vanilla stores) |
| S2, efficient UI updates | ✔ React's built-in `useSyncExternalStore` hook, with selectors | ✔ built-in selectors |
| S3, serialisable | ✔ by design | ✔ |
| S4, shared conditions | Written by us either way | Written by us either way |
| Extras | — | Middleware (persist, devtools), a well-known API |
| Size | ~50–100 lines of ours | ~1 KB dependency |

**Analysis.** The interesting part of our state is the **facts store**: typed keys, a condition evaluator, change events, save versioning. Zustand doesn't provide any of that. It only provides the subscribe-and-select plumbing, which React's `useSyncExternalStore` already offers.

**Recommendation: a custom facts store**, with the UI binding through `useSyncExternalStore`. **Zustand stays an acceptable alternative** if UI-only state (open panels, drag state on the evidence board) becomes awkward to manage. It's a low-stakes decision and easy to change, because the store is behind our own small API either way.

---

## 5. Dialogue: Ink vs. typed TypeScript data

| | **Typed TS data** (conversations as data objects) | **Ink (`inkjs`)** | Yarn Spinner (JS) |
|---|---|---|---|
| D1, ~2,000 words | ✔ comfortable at this size | ✔ | ✔ |
| D2, conditions | **Same condition system** as quests, interactables and endings (S4): one language, one evaluator, one set of tests | Ink's own conditions and variables; must be **bridged** to our facts (two sources of truth to sync) | Same bridging issue |
| D2, present a clue | A choice type we define directly | Needs external functions and custom UI glue | Similar glue |
| D3, writing comfort | Fine for two code-comfortable authors; worse for long branching prose | **Excellent** for writers; a dedicated editor (Inky) | Good |
| Validation | Type-checked; tests can verify every referenced fact or clue exists | Compile-time checks inside Ink only | Partial |
| Cost | No dependency; no compile step | Runtime dependency (tens to ~100+ KB); compile step; bridge code | Less mature JS runtime |

**Recommendation:** **typed TypeScript dialogue data for the slice.** Dialogue is about 10–15% of play time and about 2,000 words. One condition language across the whole game is worth more than Ink's writing ergonomics at this size.

**Revisit Ink if** dialogue grows past roughly 10,000 words, if conversations become deeply branching, or if a non-programmer writer joins. Because conversations are isolated data, migrating them later would be mechanical.

Shape of a conversation (schematic, not code):
```
conversation "widow_first"
  node "greet": speaker widow, line "…"
    choice "Ask about the second cup"   if: clue.two_cups          effects: —                      → "cups"
    choice "Show the boots"             present: clue.boots        effects: trust.widow -1 if wrong → "boots"
    choice "Tell her about her husband" if: conclusion.widow_husband
                                        effects: shared.widow_husband = true, trust.widow +1       → "told"
    choice "Leave"                                                                                → end
```

---

## 6. Other components

| Need | Choice | Why |
|---|---|---|
| GLB loading | three.js `GLTFLoader` + `KTX2Loader` + `MeshoptDecoder` (all ship with three.js) | No extra dependency |
| Animation | three.js `AnimationMixer` + a small state machine per character | Built in; a shared humanoid skeleton reuses clips |
| Audio (A1) | three.js `AudioListener`, `PositionalAudio`, plus our ~100-line bus/mixer | Built on Web Audio; no extra library |
| Post-processing | Minimal: tone mapping (built into the renderer), fog (built in), one custom pass for colour grading and strain distortion | A full post-processing library is not needed for 1–2 cheap passes |
| Navigation | Waypoint graphs with A* (~50 lines) | Small scale; navmesh not needed |
| Asset optimisation | glTF-Transform CLI (dev-time) | Meshopt, KTX2, resizing, pruning |
| Performance stats | `renderer.info` + our own overlay (or `stats.js`, tiny, dev-only) | — |
| Dev tweaking panel | `lil-gui` (tiny, dev-only, the same panel three.js examples use) | Tuning movement and camera feel; optional |
| Tests (T1) | Vitest | [APPROVED CANDIDATE] |
| Browser smoke test | Playwright, **later** (after the slice) | Not needed early |

---

## 7. Hosting

Deferred **[APPROVED]**. Any static host works. Likely itch.io for playtests.

## 8. Browser support

Desktop Chrome, Edge, Firefox, Safari 17+. WebGL2. WebGPU **[NOT NEEDED NOW]**. Using standard three.js materials keeps a later switch possible.

## 9. Decisions this document asks you to make

1. ~~Rendering~~: **approved**, plain three.js + React UI (conditional on architecture §22).
2. **Approve the collision spike plan** (Octree → three-mesh-bvh → Rapier only if needed).
3. **Custom facts store (recommended) vs. Zustand.**
4. **Typed TS dialogue now; Ink deferred.**
5. TypeScript strict (the brief's preference).

## Sources (from v0.1 research)
- [R3F v9 migration guide](https://r3f.docs.pmnd.rs/tutorials/v9-migration-guide) · [R3F v10 beta notes](https://newreleases.io/project/npm/@react-three/fiber/release/10.0.0-beta.1)
- [three.js WebGPURenderer manual](https://threejs.org/manual/en/webgpurenderer)
- [react-three-rapier](https://github.com/pmndrs/react-three-rapier) · [ecctrl](https://cdn.jsdelivr.net/npm/ecctrl@2.0.0/README.md) · [BVHEcctrl / three-mesh-bvh approach](https://cdn.jsdelivr.net/npm/bvhecctrl@0.0.18/readme.md)
