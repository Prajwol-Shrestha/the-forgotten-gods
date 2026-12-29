# Vespera Engine Assessment — Addendum to the Blood Feasibility Review

**Date:** 2026-12-29
**Subject:** [`sijanstu/vespera-engine`](https://github.com/sijanstu/vespera-engine) — "a dual-core game engine: deterministic Blood/WASM simulation + raw WebGL2 PBR renderer"
**Scope:** Read-only inspection of the public repository, live deployment and built Wasm artifact. No Aethra code changed.
**Companion documents:** [`BLOOD_FEASIBILITY_REVIEW.md`](BLOOD_FEASIBILITY_REVIEW.md), [`BLOOD_ARCHITECTURE_PROPOSAL.md`](BLOOD_ARCHITECTURE_PROPOSAL.md), [`benchmark/BLOOD_BENCHMARK_SPEC.md`](benchmark/BLOOD_BENCHMARK_SPEC.md), [`BLOOD_RISKS_AND_OPEN_QUESTIONS.md`](BLOOD_RISKS_AND_OPEN_QUESTIONS.md).

---

## 1. Bottom line

**Vespera is useful, real-world evidence that the hybrid split can work in a browser. It does not change the recommendation to keep Aethra on TypeScript, and it is not evidence that Blood would outperform TypeScript on Aethra's workloads.**

It is the most complete public example inspected of Blood compiling to a browser Wasm module that drives a playable 3D game: a zero-import `world.wasm` (66,072 bytes raw / 22,309 bytes gzip at inspection) with 26 exports, instantiated and exercised, beside a 5,171-line hand-written JS/WebGL2 renderer. That validates the *pattern* proposed for Aethra's hybrid option (host-owned loop, flat numeric buffers, batched exports, presentation in JS). It does not validate Blood for rendering, React/DOM UI, audio, GLB loading, saves or Aethra's mesh collision, and it contains no TypeScript-vs-Blood benchmark.

---

## 2. What was verified

| Item | Finding | How verified |
|---|---|---|
| Repository state | `main` at `254829b` (2026-12-29 09:45 +0545); created 2026-12-28 19:43 UTC; 62 commits by one contributor in roughly nine hours; 0 stars/forks at inspection | GitHub API, local clone, commit history |
| Licence | MIT | GitHub API / `LICENSE` |
| Blood version | Pinned to Blood v0.0.25; CI downloads a checksummed Linux archive; `blood build bridge --target wasm32-unknown-unknown --emit cdylib -o retina/world.wasm` | `README.md`, `Makefile`, `.github/workflows/pages.yml` |
| Architecture | Blood owns deterministic simulation/world/gameplay state; raw WebGL2/JS owns rendering, input, camera, DOM HUD | `ARCHITECTURE.md`, source |
| Code size | 53 `.blood` files (~4,257 lines) plus one ~5,171-line / 257 KB `retina/renderer.js`; no three.js, React or other 3D framework | Local clone line counts |
| Wasm artifact (live) | 66,072 bytes raw, 22,309 bytes gzip; **zero imports**; 17 initial memory pages (1.1 MB); exports `memory`, `__wasm_call_ctors`, `blood_alloc`, `blood_free`, `__blood_last_trap_ptr`, 20 `vespera_*` functions | Downloaded from live site; `WebAssembly.Module.imports/exports`; instantiated in Node; `vespera_preset_count() === 5n`, `vespera_grid_size() === 513n` |
| Host boundary | JS calls `blood_alloc`, writes/reads `Float32Array` views on `wasm.memory.buffer`, calls one batched export per subsystem per fixed 60 Hz tick; no wasm→JS imports or callbacks | `retina/renderer.js` — `initWasm`, `generateWorld`, `stepSim`, gameplay calls |
| Gameplay scope | World generation, 513² heightfield/scatter, 140 boids, player heightfield physics, sun/wind, inventory/quests/combat/slime AI are in Blood; rendering, camera, input, prop/box/cylinder collision, interaction targeting and HUD are JS | `bridge/*.blood`, `runtime/player.blood`, `gameplay/gameplay.blood`, `retina/renderer.js` |
| Tests | 39 `test` blocks found in `*_tests.blood`; the badge/README say 40; CI deploys Pages but does not run `blood test`/`blood lint` | Local grep and workflow file |
| Live deployment | `https://vespera.sijanbhandari.com.np/play.html` returns 200, but the TLS certificate is for `*.github.io`, not the custom host — browsers/curl reject it without bypassing certificate validation | `curl`, `openssl s_client` |

**Caveat on the Wasm check:** instantiation was verified in Node on the downloaded module, not in a browser. The live page's JavaScript code path and assets were inspected but not executed interactively.

---

## 3. What Vespera demonstrates well

1. **Zero-import Blood Wasm is practical for a game core.** The built module needs no host imports, no external JS glue from Blood, and no WASI runtime. A plain `WebAssembly.instantiate(bytes)` plus `blood_alloc`/`blood_free` was sufficient.
2. **Flat `f32` buffers are a workable simulation/render boundary.** Simulation state lives in preallocated Wasm buffers that JS reads directly for rendering, HUD and gameplay state, without per-frame serialization.
3. **The host owns time, input and the event loop.** The browser supplies fixed 60 Hz ticks and `dt`; Blood is called synchronously. This matches Aethra's fixed-step accumulator and avoids Blood's missing browser event loop/async model.
4. **A small game-core module is possible.** 66 KB raw / 22 KB gzip for procedural world generation plus runtime and a gameplay loop is encouraging for startup budgets — though download/compile/instantiate and zone-upload timings were not measured.
5. **A hybrid boundary lets JS keep the parts Blood cannot own.** Input, camera feel, DOM HUD, WebGL2 and — notably — box/cylinder collision resolution remain JS. This is consistent with keeping three.js, React, audio and browser integration in TypeScript for Aethra.
6. **Blood's native tests can drive development.** The repo defines property tests for math, physics, ECS, sim and gameplay. (How consistently they pass in CI was not verifiable from the repo's own workflows.)

---

## 4. Why it does not change the Aethra recommendation

### 4.1 It solves a different integration problem

Vespera wrote its renderer from scratch in raw WebGL2 (257 KB, ~1,116 `gl.*` calls) with DOM/CSS HUD and no audio, GLB/KTX2 asset pipeline, React UI, save/load or content system. Aethra instead uses:

- **three.js** for rendering/scene graph/materials/GLB loading, not raw WebGL calls;
- **React** plus stores and a typed `GameApi`;
- **Web Audio** with streamed beds/music and spatial nodes;
- **versioned saves** and migrations via `localStorage`;
- **typed content** (dialogue, clues, conclusions, interactables, zones) and 25 Vitest suites.

Vespera proves the Blood↔JS boundary works for its own fixed-array state. It does not test three.js scene integration, React updates, content pipelines, save compatibility or audio. Its 257 KB renderer is also a counterpoint: moving the whole game to a dual-core design meant building a large custom renderer, which Aethra does not need to do.

### 4.2 It leaves the hard collision case in JavaScript

Vespera's `runtime/player.blood` handles movement against the **heightfield** only. Collision against buildings, fences, trees, rocks and lamps is a multi-iteration JS routine (`resolveCollisions` in `renderer.js`) that writes the resolved position back into the Blood player buffer. Its `physics/` package (Q8 spheres, AABBs, spatial hash) is a separate deterministic library; it is not what resolves the game's production prop collisions.

Aethra's collision problem is mesh-based (`COL_*` meshes, capsule contacts, raycasts, camera spring-arm) and has the explicit ≤ 1 ms budget. Vespera neither ports that workload to Blood nor benchmarks it. So Aethra's best hybrid candidate is still untested by Vespera.

### 4.3 It is a prototype, not a maturity signal

- Repository age at inspection: **under one day**; one contributor; no issue/PR/independent review history yet.
- README performance claims are internally inconsistent: the architecture doc says a full tick of **0.4–1.5 ms**, while the README repeats four versions of a performance paragraph claiming **0.1–0.3 ms** or **0.1–0.2 ms** with different prop counts (1,694 / 2,828 / 3,178 / 5,221 / 6,029) all described as final/captured.
- The only tick timing is an in-page `performance.now()` around `stepSim()`. It excludes rendering, HUD syncing and browser compositing, has **no TypeScript baseline**, no controlled environment, no statistics and no reproduction script in the repo.
- Test badge/README count (40) differs from the 39 test blocks found; CI does not visibly execute tests/lint.
- "Deterministic / byte-identical" is a design goal here; parts of gameplay use `f32` `sin`/`cos`/`hypot`/`atan2`, and no cross-browser determinism suite is present.
- Live demo's custom-domain TLS certificate is invalid (serves `*.github.io`), so normal browser use gets a warning until fixed.
- It pins Blood **v0.0.25** (one release behind the already-moving v0.0.26 inspected in the main review).

None of this diminishes it as an impressive showcase. It does mean it should be treated as an existence proof/pattern reference, not as production validation or benchmark evidence.

### 4.4 No comparative performance evidence

Vespera compares nothing. It has no TypeScript implementation of the same algorithms and no measurements of boundary, startup, memory, build time or iteration time — the dimensions in [`benchmark/BLOOD_BENCHMARK_SPEC.md`](benchmark/BLOOD_BENCHMARK_SPEC.md). Its low tick time may simply reflect how cheap its simulation workload is (140 boids, 15 slimes, a heightfield player) and how much of the real per-frame work (rendering, prop collision, targeting, DOM) remains in JS. It is not evidence that Blood would beat TypeScript in Aethra.

---

## 5. Effect on the architecture decision and risks

| Existing item | Effect of Vespera evidence |
|---|---|
| Main recommendation (Option A now; Option C only after benchmark) | **Unchanged.** Vespera reinforces that keeping presentation/browser integration in JS/TS is the practical split, but gives no Aethra-specific speedup evidence. |
| Browser/Wasm capability concern | **Partially reduced.** A complete browser game's core has been shown running as a zero-import Blood Wasm module with flat buffers and host-driven ticks, beyond the `pkg/ui/web` example. Still no supported general JS/DOM binding layer, and three.js/React/WebGL2-from-Blood remain out of scope. |
| Three.js/React integration | **Unchanged / still unverified by Vespera.** Vespera uses no three.js or React. |
| Collision hybrid candidate (Gate 1) | **Still the right first experiment.** Vespera explicitly left mesh/box/cylinder collision in JS, so Aethra's collision-to-Blood question still needs its own benchmark. |
| Toolchain/iteration risk | **Unchanged.** Vespera uses the same Blood + wasm-ld build and has no Vite HMR/TS integration; its `make world` is a manual prebuild step. |
| Wasm module size/startup | **Encouraging but incomplete.** 66 KB / 22 KB gzip for a game core is a good sign; cold compile/instantiate/upload in browsers still must be measured. |
| Maturity risk | **Unchanged.** Vespera is a sub-day-old single-author showcase on Blood 0.0.25; Blood itself is still pre-alpha. |

**Suggested note in future discussions:** cite Vespera as "a working prototype that proves the zero-import Blood-Wasm + JS/WebGL2 split is possible," not as "a Blood engine that is faster than TypeScript" or "a production-ready browser integration."

---

## 6. Optional low-cost follow-up (not required)

If the team wants a stronger reference, the highest-value next steps remain the Aethra-specific benchmark and a minimal hello-world Wasm integration spike. A separate optional exercise could reimplement one tiny Aethra kernel (e.g. a raycast over a flat triangle list) in the Vespera style and compare it with the TypeScript oracle — but that is exactly Gate 0 of the benchmark spec in miniature and should not bypass it.
