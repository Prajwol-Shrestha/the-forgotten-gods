# Blood Architecture Proposal — Aethra

**Date:** 2026-12-29
**Status:** Proposal for review. No production changes authorised by this document.
**Companion documents:** [`BLOOD_FEASIBILITY_REVIEW.md`](BLOOD_FEASIBILITY_REVIEW.md) (capabilities and system evaluation), [`benchmark/BLOOD_BENCHMARK_SPEC.md`](benchmark/BLOOD_BENCHMARK_SPEC.md), [`BLOOD_RISKS_AND_OPEN_QUESTIONS.md`](BLOOD_RISKS_AND_OPEN_QUESTIONS.md).

---

## 1. Recommendation

**Adopt Option A (keep the current TypeScript architecture) for the foreseeable vertical-slice and art-production work. Do not do Option B. Treat Option C as a gated experiment for one pure collision/query kernel only after the benchmark spec has been run and passes pre-registered thresholds.**

The reasoning in one paragraph: Aethra's approved architecture already separates plain-TS game logic from three.js and React, owns one explicit fixed-step loop, throttles non-critical systems, and keeps the UI bridge narrow. Blood cannot touch the browser-facing majority of the game (React, three.js/WebGL, Web Audio, DOM input, GLB/KTX2 loading, storage, async zone loading), and the pure computation remaining is small and already inside tight budgets. Blood is pre-alpha with breaking releases, a second native toolchain, no browser binding generator, and open wasm correctness/size bugs. A hybrid would add a second language, build system, memory model and test harness to chase an unmeasured speedup on work that is not currently the frame bottleneck.

This is not a permanent "no": §6 defines the conditions and the single experiment that would reopen the decision.

---

## 2. Option A — Keep the current TypeScript architecture

### What it means

Keep `Game` + systems in plain TypeScript, React for UI, three.js for the world, fixed 60 Hz simulation, existing facts/events/save design and existing tests. No new runtime dependency or toolchain.

### Benefits

- **Matches the approved architecture and working code.** `TECHNICAL_ARCHITECTURE.md` §22 and decisions D-33–D-41 are built and tested; 25 test files cover loop, controller, collision, bindings, save compatibility, audio, dialogue, facts, etc.
- **One language, one build, one debugger.** Vite HMR for UI/content, dev resume for runtime reload, GLB live reload, TypeScript type checking across content and game, Vitest with no browser.
- **Direct browser access.** Input, pointer lock, visibility, Web Audio, GLB loading, `localStorage`, three.js scene graph and React stores are used where they live; no marshalling layer, no duplicated geometry/data, no wasm memory growth or trap recovery.
- **Best iteration speed.** Editing movement tuning, dialogue, content or system code takes seconds; a native compile/link step is not in the loop.
- **Small, auditable surface.** One implementation of facts/conditions/save format; the strain rule (never touches facts) is enforced by module boundaries; tests are plain TS.
- **Performance headroom is still unproven to be a problem.** Rendering dominates; simulation is throttled/event-driven by design; hot paths already avoid allocations. If a specific cost shows up, the architecture's engine/game split lets it be optimized in TS first (fewer allocations, simpler spatial queries, caching) or later isolated.

### Disadvantages

- **JS-level performance and memory safety.** No compile-time ownership, no refinement types, GC pauses possible if allocation discipline slips. Mitigated by existing zero-allocation rules, typed interfaces and tests, but not eliminated.
- **No AOT numeric compilation.** Very large dense numeric loops (thousands of entities, heavy geometry processing) would eventually favour native/WASM.
- **TypeScript content executes as data/code in JS.** Not a weakness at the current scale (~2,000 words dialogue, tens of clues); could matter if content/logic grows by orders of magnitude.
- **Future pressure could force a late migration.** If profiling much later shows collision/AI dominating frame time, the team would start the Blood experiment with less schedule slack. The narrow interfaces and tests reduce this risk.

### Long-term maintenance

Lowest maintenance burden: one toolchain, one dependency story (`three`, `react`, `react-dom`), active TypeScript/Vite/Vitest ecosystem. Risk is ordinary code growth and JS performance ceilings, which profiling can catch.

---

## 3. Option B — Rewrite the entire game runtime in Blood

### What it means

Move game core — runtime, movement, collision, camera logic, interaction, NPC/dialogue brains, investigation, world state, zone orchestration, save pipeline — to Blood compiled to wasm, retaining TypeScript/three.js for rendering and React for UI.

### Benefits

- Single ownership-checked implementation of all simulation/narrative logic, deterministic memory management, potential numeric speed on heavy kernels.
- Compile-time `fails`/`needs` effects could clarify error and service boundaries in the logic layer.
- One fixed-step simulation core could theoretically be tested natively via `blood test` without a browser.

### Disadvantages

- **Most of the "runtime" cannot move.** The runtime is an orchestrator of browser APIs: `requestAnimationFrame`, `ResizeObserver`, pointer lock, `visibilitychange`, async GLB/KTX2 loading with `AbortController`, three.js scene graph/materials/animation mixers, Web Audio graphs, `localStorage`, React `GameApi`. Blood has no DOM/WebGL/Web Audio/storage/async browser integration and no host event loop or threads on wasm; every one of those would remain JS and need a hand-written RPC/serialization layer.
- **Massive rewrite and regression risk.** ~5.5k lines of game/engine TS plus 1.25k lines of content and 28 test files; controller feel, camera behaviour, save compatibility fixtures, zone disposal/leak discipline and level validation would all need re-proving in a new language. Movement/collision correctness is feel-critical, not just numerically checkable.
- **Serialization becomes the architecture.** Facts, events, dialogue content, conditions, UI state, save snapshots, asset metadata and audio cues would cross a byte boundary; every change needs ABI/host updates by hand (no binding generator yet).
- **Iteration and debugging regress.** No Vite HMR for the core, separate wasm rebuild/link, weaker browser debug story, trap recovery/state rehydration, and pre-alpha breaking releases requiring migration work on a hobby schedule.
- **No evidence of need.** Rendering dominates the frame; simulation is throttled. Rewriting the runtime is an enormous bet on unmeasured gains and an unstable 0.x language.
- **Content authoring worsens.** Typed TS dialogue/investigation content validated by tests would move to Blood structs or a serialized data format, losing TS ergonomics and type inference across content and game.

### Long-term maintenance

Highest cost: two ecosystems permanently, a bespoke host ABI, migration debt from Blood 0.x churn, and a large regression surface for a small hobby project. Not recommended under any near-term scenario.

---

## 4. Option C — Hybrid: Blood/WASM for selected game logic, TypeScript for browser integration, rendering and UI

### What it means

Keep Aethra's TypeScript runtime, three.js rendering, React UI, audio, asset/zone loading and saves. Move one or a few pure, hot, batchable computations into a Blood-compiled wasm module behind explicit TypeScript interfaces. The JS runtime stays the owner of the loop, browser state and data; the wasm module is a stateless or explicitly-stateful worker over plain numeric/byte data.

### Benefits

- **Targets only the workload where wasm can win** (allocation-free numeric kernels over fixed data) without rewriting browser-bound systems.
- **Keeps current UI/content/save workflow** and all existing tests; the game remains playable if the wasm path is disabled or fails (TS fallback).
- **Incremental and reversible.** Each experiment can sit behind a dev flag and A/B compare identical inputs against the TS implementation.
- **Can reuse the existing architecture's seams.** `CollisionWorld` (raycast/capsule/contact), `pickFocus` scoring and pure state functions already have narrow interfaces; systems communicate through facts/events and don't reach into each other.
- **Potential future portability** if simulation ever needs to run in a worker or server (not a current requirement).

### Disadvantages

- **Two toolchains forever (or until reverted).** Blood compiler + `wasm-ld` on every dev machine and CI, separate build artifacts, version pinning, and a custom Vite plugin or prebuild step; pre-alpha breaking changes may force periodic migrations of the Blood half.
- **Boundary tax.** Every crossing is manual ABI: no JS objects, no strings without UTF-8 copies, no Promises, no callbacks by default, `u64` BigInts, typed-array views invalidated by `memory.grow`, per-item calls must be batched. A per-frame boundary only wins if the work per crossing is large; Aethra's individual systems are small.
- **Data duplication.** Collision would keep three.js geometry/Octree plus flat triangle data and spatial index in wasm linear memory; memory grows and never shrinks; on weak laptops this competes with GPU/system memory budgets.
- **Split testing/debugging.** Logic has two implementations during migration and must be parity-tested; Blood native tests and browser wasm runs are separate from Vitest; browser debugging is harder; a wasm trap needs a recovery policy.
- **Split source of truth risk.** Facts/conditions/content/save must stay in one place. Any logic moved to Blood that touches narrative state would need facts mirrored or serialized; that danger argues for restricting Blood to pure geometry/math with no persistence.
- **Build/iteration cost.** Editing a Blood kernel requires native compile/link and module reload; current Vite HMR and dev resume don't cover wasm. This slows feel tuning, which is critical for Aethra.
- **Maintenance of a hybrid boundary** (ABI drift checks like `pkg/ui/web/js/abi_check.js`, loader, allocator lifecycle, fallbacks) is permanent overhead even after the novelty wears off.

### What a hybrid would and would not contain

| Layer | Owner in a hybrid | Why |
|---|---|---|
| Browser, DOM, React, `GameApi` stores | TypeScript | Only React/DOM can do this; keeps UI iteration fast. |
| Fixed-step loop, input, pointer lock, time | TypeScript | Host loop and clock; passes batched actions into wasm. |
| three.js scene, WebGL, post, materials | TypeScript/GLSL | No Blood WebGL/Three bindings; rendering dominates anyway. |
| GLB/KTX2 loading, validation, binding, disposal | TypeScript | Browser loaders, extras, three.js objects, asset cache. |
| Audio, storage, saves, UI panels | TypeScript | Browser APIs; rare/small work; compatibility-critical. |
| Facts, events, conditions, dialogue, investigation, endings | TypeScript | Narrative source of truth; chatty, small, UI/save-coupled. |
| NPC orchestration/animation placement | TypeScript (potential later batch only) | Small count and three.js-coupled; no proven need. |
| Collision spatial index + ray/capsule queries | **Hybrid candidate** | Pure geometry over fixed triangle data; only explicit CPU budget; batchable per step. |
| Player controller math | TypeScript now; bundled with collision only | Depends on collision queries and input/feel tuning; small on its own. |
| Camera rig / interaction / Echo / puzzles | TypeScript | Per-frame browser/three.js orchestration; tiny math. |

If collision is ever moved, keep the existing `CollisionWorld` TypeScript interface as the seam: `raycast`, `capsuleContact`, `surfaceAt`, with a dev flag selecting TS or wasm and a parity check on identical queries. `CharacterController`, camera, interaction and triggers continue to call the interface unchanged.

### Long-term maintenance

Moderate-to-high while the hybrid exists: two languages/toolchains, ABI maintenance, duplicated data, parity tests, plus fallback code. Justified only by a measurable, persistent frame-time win (or a capability TS cannot provide) that outweighs the added complexity. Not justified by novelty or by unrelated Blood-vs-Rust benchmarks.

---

## 5. Comparison

| Criterion | A. Keep TS | B. Full runtime in Blood | C. Hybrid kernel |
|---|---|---|---|
| Implementation risk | Low now; future ceiling possible | Very high (rewrite + missing browser host) | Medium (isolated, but new boundary) |
| Frame-time upside | None beyond normal TS optimization | Unproven; rendering still dominant | Only if chosen kernel is hot and batched |
| Browser integration | Direct | Mostly remains JS anyway + RPC | Direct for browser, ABI for kernel |
| Iteration speed | Best (Vite HMR, Vitest) | Worst | Worse for kernel, unchanged elsewhere |
| Debuggability | Good (DevTools + tests) | Poor in wasm | Two debug paths; trap recovery needed |
| Toolchain/deps | Minimal (three/react/vite/ts/vitest) | Adds Blood + LLVM/wasm-ld | Adds Blood + LLVM/wasm-ld permanently |
| Long-term maintenance | Lowest | Highest | Elevated while hybrid exists |
| Reversibility | — | Very low | High if behind a flag |
| Fit with project size (2 people, hobby) | Best | Poor | Acceptable only for one proven kernel |
| Evidence today | Existing tests/budgets | None | None until benchmark runs |

---

## 6. Incremental migration strategy (only if pursued)

**Principle:** the existing game stays the only playable game at every step. Blood code is additive, behind interfaces/flags, with TypeScript authoritative until parity and performance are proven. No save format, content format, rendering path or React interface changes.

### Gate 0 — Benchmark only (no production code)

Run [`benchmark/BLOOD_BENCHMARK_SPEC.md`](benchmark/BLOOD_BENCHMARK_SPEC.md) as a standalone harness outside `src/` (future work; not part of this review). It implements the five workloads in TS and Blood with identical algorithms/inputs, measures browser execution, boundary, startup, memory, build and iteration time.
**Stop here unless all pass:** correct parity, lower end-to-end simulation+communication cost with meaningful headroom, acceptable startup/memory, acceptable build/iteration overhead. No production change is authorised by benchmark success alone.

### Gate 1 — First experiment: collision ray-query kernel (dev-only)

**Why this subsystem:** collision is the only game system with an explicit CPU budget (≤ 1 ms), its queries are pure and deterministic over fixed geometry, and the existing `CollisionWorld` interface gives a clean seam used by movement, camera, interaction, NPC placement, Echo and audio. It has no UI, save, async or battery interaction.

**Scope of the experiment (strictly limited):**

1. Extract zone `COL_*` world-space triangles once at `zoneLoader` time into a flat, indexed float32/uint32 buffer (existing collision meshes already exist; this is derived data, not a new asset pipeline).
2. Build a Blood module implementing **only** a spatial index (e.g. BVH or grid matching the TS oracle) and `raycast(origin, dir, maxDistance) -> hit{distance, normal}`. Use a single batched entry: upload triangles per zone; run N ray queries per call and write results into an output plane.
3. Keep three.js Octree as the authoritative implementation. Add a dev-only feature flag that calls the wasm kernel for a read-only subset of `CollisionWorld.raycast` calls (or mirrors queries in shadow mode to compare results without affecting gameplay). TS fallback on any error/trap.
4. Cross-check every query against the TS oracle over a frozen fixture set (fixed positions/directions from both zones and test-course) plus recorded in-game traces; require identical hit/no-hit and distance/normal within float tolerance.
5. Measure in the running game and in the benchmark harness: per-query time including call/copy overhead, zone-init upload, linear memory high-water, and frame time p50/p95 vs the current Octree path. Confirm no change to movement feel (controller untouched).
6. Do not touch capsule contact, movement, camera, interaction, saves, UI or content in this experiment.

**Acceptance criteria (pre-registered before running):** parity gates pass across all fixtures; in-game frame/CPU improvement is measurable and meaningful against the existing ≤ 1 ms collision budget (e.g. ≥ 20% end-to-end reduction in measured collision+simulation cost, not just inner loop); startup upload does not visibly delay zone load or inflate loading budget; memory increase is acceptable on the Low/Medium tiers; dev iteration remains workable. Otherwise delete the experiment and keep TS.

**Rollback:** remove the flag/module and dev-only loader; because TS was always authoritative, no data or save migration is needed.

### Gate 2 — Only after Gate 1 succeeds

Consider extending the same wasm collision world to capsule contact and letting `CharacterController` use it via `CollisionWorld` (still keeping input/interpolation/animation in TS). Re-run the full benchmark and playtest movement feel. Only then evaluate whether NPC batches or interaction scoring justify crossing the boundary; if the interface is not stable or iteration cost exceeds benefit, stop at Gate 1 or revert.

**Never in this plan:** React UI, rendering/WebGL, audio, GLB/asset loading, zone management, saves/storage, dialogue/investigation/content, or a full runtime rewrite. If a future need touches those, it requires a new decision — current Blood capabilities do not support them.

### First experiment summary

| Item | Choice |
|---|---|
| Isolated subsystem | **Collision ray-query kernel** (geometry queries only) behind existing `CollisionWorld`, dev-flagged |
| Why isolated | Pure numeric, fixed input, no browser/DOM/UI/save/content coupling, existing seam and explicit CPU budget |
| Game playable throughout | Yes: TS Octree remains authoritative; flag defaults off; wasm failure falls back |
| Evidence required to continue | Parity on frozen + recorded fixtures; end-to-end gain including boundary/startup/memory; manageable iteration workflow |

---

## 7. Conditions to revisit / exit criteria

Reopen the architecture decision only when **all** of these hold:

1. **A measured need:** profiling shows a pure numeric workload in Aethra consuming a material share of the frame/simulation budget (or a new gameplay/scale requirement), and TS-side optimisation has been tried.
2. **Blood maturity:** a stable release posture (ideally 1.0 or a credible backward-compatibility commitment), a pinned version with acceptable churn cadence, and the ownership checker/wasm correctness issues material to the chosen kernel resolved.
3. **Browser integration friction fixed:** at minimum, a verified, repeatable browser/TS binding story (generated bindings or accepted hand-written ABI with drift checks), configurable wasm imports if needed, browser debugging/source mapping or trap story, and clear recovery semantics.
4. **Verified wasm/toolchain:** CI builds and tests the module on target platforms; wasm-ld/toolchain requirements acceptable for dev machines and CI; release module size/startup acceptable against the loading budget.
5. **Benchmark proves end-to-end win:** the benchmark spec shows a worthwhile improvement after communication, startup, memory, build and iteration costs, with exact/tolerance parity.
6. **Project constraints allow it:** the team accepts two toolchains and the maintenance burden; licensing (MIT) is compatible; no conflict with the minimal-dependency principle.

Until then: **keep TypeScript, keep building the game, and revisit only if a real bottleneck appears.**
