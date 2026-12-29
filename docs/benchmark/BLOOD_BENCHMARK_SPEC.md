# Blood Benchmark Specification — Aethra

**Status:** Proposed, **not yet run**. This document defines the experiment; it does not add benchmark code, dependencies or production changes.
**Date:** 2026-12-29
**Companion documents:** [`../BLOOD_FEASIBILITY_REVIEW.md`](../BLOOD_FEASIBILITY_REVIEW.md), [`../BLOOD_ARCHITECTURE_PROPOSAL.md`](../BLOOD_ARCHITECTURE_PROPOSAL.md), [`../BLOOD_RISKS_AND_OPEN_QUESTIONS.md`](../BLOOD_RISKS_AND_OPEN_QUESTIONS.md).

---

## 1. Purpose

Determine whether moving any Aethra computation to Blood/WASM can measurably improve **end-to-end** frame/simulation cost, memory or workflow — not merely inner-loop arithmetic — using equivalent algorithms and identical inputs. A secondary goal is to measure the real cost of the integration: JS↔WASM calls, buffer copies, module startup, build and iteration time.

**Decision this informs:** whether Option C (hybrid) can ever beat Option A (TypeScript) for a specific kernel. It does not by itself authorise migration; see exit criteria in the architecture proposal.

---

## 2. Non-goals and constraints

- No production code, dependencies, save formats or existing systems changed by this benchmark.
- No comparison against unrelated Blood-vs-Rust benchmarks or marketing size/speed claims; all numbers must come from this harness on the pinned versions and the same machine/browser.
- No comparing a hand-optimised Blood implementation against naive TypeScript (or vice versa). Both halves use the same documented algorithm and data layout; only language/runtime differs.
- Do not benchmark native Blood vs browser JS; the target is Blood **wasm32** executed in the browser on the main thread (plus a separately reported worker/Node pass only if useful for diagnosis).
- Do not use `performance.now()` inside the timed region for both sides without subtracting timer overhead; validate with an outer wall clock over batches.

---

## 3. Version pinning and environment

Record in every result file:

- Aethra commit hash (`42c2722` or later).
- Blood released compiler version and commit (`v0.0.26`, release commit `5e39bf1df33b6f948a10ad29dc8060682bf0233d`; state if any other pinned version is used) and whether built from dev source.
- LLVM/Clang and `wasm-ld` versions; macOS/Linux and CPU model; memory; power/thermal state (plugged in, no low-power mode).
- Node version (for harness/optional diagnostics), browser versions and rendering backend (Chrome/ANGLE Metal, Safari, Firefox), screen/render settings; for simulation benchmarks, rendering disabled or fixed at a minimal scene so GPU noise does not mask CPU.
- Build flags: Blood `--target wasm32-unknown-unknown --emit cdylib`, optimisation level (default release; record `--opt`, `--lto`, `--symbols` if varied), `BLOOD_CPU`; TypeScript compiler and bundler versions; whether minification/sourcemaps affect results (run in Vite dev-like unbundled mode and production build separately).

Hardware: run on the reference machine once confirmed (currently described as MacBook Air M1 with 7-core GPU / 8 GB in B1; architecture docs still list reference hardware as open — record actual model). Do not compare runs across machines.

Target browsers: at minimum the current Chrome and Safari versions used by the project; Firefox if the project's browser support list includes it. Report per-browser results; a speedup must hold in the primary browsers to count.

---

## 4. Harness structure (future work, outside production paths)

Suggested standalone layout (not created now):

```
bench/blood/
  README.md
  fixtures/            # generated/pinned from real Aethra data, with hashes
  ts/                  # TS reference implementations, extracted or mirrored from src/
  blood/               # package.blood + kernels
  host/                # browser page + JS/TS loader and timing UI; Node runner
  results/             # JSON + markdown per run (machine-readable)
  run.mjs / run-browser  # orchestration, correctness gates, statistics
```

Rules:

1. **Source of truth for the reference:** copy the actual algorithms/tuning from `src/game/controller.ts`, `src/engine/collision.ts` (for collision, use an explicit standalone spatial index described below), `src/game/interaction.ts` (`pickFocus`), `src/game/dialogue.ts` (`NpcSystem` update/place logic), `src/game/facts.ts`/content `Facts` + condition evaluation. For any Blood port, document line-by-line correspondence and any deliberate simplification; a simpler benchmark algorithm must be implemented identically on both sides.
2. **Fixtures are snapshots, pinned by SHA-256:** extracted read-only from the repository; no benchmark mutates game content.
3. **No production imports in the Blood harness.** TS benchmark code should minimise divergence from production; if extraction into shared modules is later desired, that is a separate production change requiring approval.
4. **Loader implements the boundary explicitly** (same design for all workloads):
   - Module compiled once before warmup; per-workload buffer allocations done outside timed regions.
   - Inputs written to wasm linear memory through typed-array views; results read back from memory. Record bytes copied per call.
   - Typed-array views recreated after any `memory.grow`; measure growth events separately.
   - Use a single exported entry per batch (e.g. `run_player_movement(ptrIn, lenIn, ptrOut, lenOut, steps) -> checksum`) rather than per-entity calls, matching how a real adapter would batch a fixed step. Also run a "chatty" variant for boundary-cost characterisation only, not as the headline comparison.
5. **Both sides run in the same browser page/process**, alternating, with the same fixture buffers and JS output verification.

---

## 5. Workloads

All workloads run deterministic fixed-step simulations with recorded/scripted inputs and no DOM, network or rendering. Each returns a checksum/output vector that must match the oracle. Iteration counts should produce ≥ 25 ms per sample in release mode; tune and record.

### 5.1 W1 — Player movement calculations

- **Reference algorithm:** `CharacterController.steer` + kinematic integration from `src/game/controller.ts`, with collision queries served by a **fixed synthetic query oracle** (see below) so W1 measures movement math independently of spatial index cost.
- **Inputs:** 6,000 fixed steps (100 s at 60 Hz) of a scripted `MoveInput` sequence (walk, run, stop, reverse, strafe, diagonal, dodge-window speeds); movement tuning values copied from `movementTuning`. 3 script variants (open ground, regular obstacle pattern, stairs/slope pattern).
- **Collision oracle:** precomputed/scripted ground height and wall contacts, or a simple deterministic analytic world identical on both sides (e.g. flat plane + vertical walls + step function). Keep queries cheap and identical; no three.js Octree in this workload.
- **Outputs:** final position, velocity, facing, grounded state, speed, stepOffset per step hashed (FNV-1a over f64 bit patterns) plus a tolerance check against TS within 1e-6.
- **What it isolates:** steering/turn-slowdown/acceleration/gravity/slope logic. **Do not** extrapolate this to full movement cost without collision.

### 5.2 W2 — Collision calculations

- **Reference algorithm:** a standalone spatial index and queries implemented identically in TS and Blood: choose one simple algorithm both can implement (e.g. a flattened BVH over triangles with ray-triangle Möller–Trumbore and capsule-vs-triangle closest-point tests, or a uniform grid over triangles). Do **not** compare Blood BVH against three.js Octree as if equivalent; if using three.js Octree as the TS baseline, the Blood port must implement the same octree rules/padding, or run a separate "current production baseline" row clearly labelled as a different algorithm.
- **Primary row (algorithm parity):** identical BVH/grid + triangle queries on flat world-space `COL_*`-equivalent triangle fixtures extracted from `public/assets/zones/village.glb` and `sanctuary.glb` (collision meshes only; record triangle counts, e.g. low-poly greybox currently ~tens of KB GLB files).
- **Queries:** the controller's actual query recipe per fixed step: 5 downward ground rays at footprint offsets, horizontal sub-step capsule contact attempts (up to 4 iterations), 1 overhead ray; plus camera-style ray queries (5 rays against walls); plus interaction LOS rays; plus surfaceAt-style ray (less frequent). Use a scripted 1,800-step path per zone (30 s) visiting open ground, walls, stairs/doorways, tight interiors and the lower chamber.
- **Inputs:** triangle soup + query script (origins/directions/max distances) or step inputs driving the same query sequence. To keep W2 independent of controller language differences, pre-generate the exact query sequence from the TS controller and replay it on both spatial indexes (query-only benchmark) **and** include a combined W1+W2 run.
- **Outputs:** hit/miss, distance, normal, contact depth/normal per query, hashed; parity within 1e-5 or exact for flags/IDs.
- **Report separately:** build/index construction time at zone load, memory footprint of triangles/index (JS heap vs wasm linear memory), query time, and end-to-end W1+W2 step time including boundary.

### 5.3 W3 — Spatial queries

- **Reference algorithm:** `pickFocus` from `src/game/interaction.ts` (radius 3 m, 65° flattened angle, score `2*cos − distance/radius`, LOS callback) and the small registry checks used by triggers/ambience/echo (`Box3.containsPoint` equivalent, nearest echo site, interaction candidates including 5 NPCs).
- **Inputs:** fixture with 48 interactable anchors + 5 NPC anchors + 12 trigger boxes + 6 echo sites (match real zone content counts; record actual counts extracted from content at benchmark time). Run the real throttled cadence: 1,800 simulation steps at 60 Hz, scoring every 4th step (15 Hz) with a scripted player path and camera yaw (2,700 scoring passes). Include a stress variant with 500 anchors/100 boxes to characterise scaling.
- **LOS:** use the W2 query oracle or a fixed precomputed visibility table, identical on both sides, so W3 is scoring/containment rather than raycast (report separately if combined).
- **Outputs:** focused ID per scoring pass, score values, trigger enter/exit events, ambience ID, nearest site ID; parity exact for IDs and < 1e-6 for scores.
- **What it isolates:** spatial filtering/scoring/trigger checks, called in a realistic batch once per scoring tick.

### 5.4 W4 — NPC updates

- **Reference algorithm:** `NpcSystem.update` and `place` logic (`src/game/dialogue.ts`), plus the small FSM/state update and rule selection from `NpcDef` (places `when` conditions resolved via facts evaluator), look-at smoothing, personal-space push-out against player, bark cooldown/selection with a deterministic RNG (seeded LCG identical both sides), and 10 Hz placement every 30 steps. Animate-only figure updates excluded (three.js).
- **Inputs:** 5 NPC definitions/fixture positions and player path fixture (scripted 6,000 steps/100 s); facts fixture with ~30 boolean/number facts and rule conditions from `src/content/dialogue.ts`; deterministic RNG seed.
- **Variants:** baseline 5 NPCs; stress 50 NPCs (report separately; do not let stress replace baseline).
- **Outputs:** per-step NPC positions/facings, personal-space corrections, chosen spot IDs, bark IDs/cooldowns, rule evaluation results, hashed; parity within 1e-6 for floats, exact for IDs.
- **Boundary:** one batched call per simulation step (or every N steps if the real adapter throttles placement/scoring; record the batching used and match it in the hot comparison).

### 5.5 W5 — World-state processing

- **Reference algorithm:** `Facts` store (`src/game/facts.ts`): typed flat map get/set with change events, `evaluate` over `Condition` (`all`, `any`, `not`, `count`, comparisons), `snapshot`/`restore`, `validateFacts`; plus `applyEffects`/`matchConclusion`/`journalQuestions` style derived queries over the real content registry generated from `src/content/*` (record number of fact keys, clues, conclusions; approx. 100–200 facts).
- **Inputs:** deterministic operation tape of 200,000 mixed operations representing a session: gets/sets of facts (including repeated sets and no-op sets), condition evaluations (dialogue choices, interactable gates, NPC rules, ending requirements), discovery events, board connect checks, and periodic snapshots/validation. Provide two tapes: **narrative-event cadence** (sparse, ~2k events/session) and **stress cadence** (dense) — report both, but judge migration on the narrative cadence and total frame impact.
- **Outputs:** return values, emitted event sequence (key/value/source), snapshot hashes; parity exact.
- **Boundary:** for the headline number, pass the whole event tape in one call and read outputs once (this is unrealistically generous) **and** report a realistic variant where TS runtime invokes wasm per simulation step with queued commands/results as it would in production. Also measure per-call overhead (W10).
- **Note:** this workload exists to test the hypothesis, not because migration of narrative state is recommended. If the result is "Blood is faster in isolation but boundary dominates", that is a valid decision input.

---

## 6. Boundary and overhead suite

Measure separately on the same page, 100,000 iterations after warmup (statistics as §8):

| Test | What it measures |
|---|---|
| **B0 empty call** | JS→wasm exported function returning a constant (call overhead floor). |
| **B1 scalar args** | Struct-by-value or scalar args returning a scalar; compare with B0. |
| **B2 buffer copy** | Copy 1 KiB, 64 KiB and 1 MiB input from JS to wasm memory and write a result back (both directions timed; report throughput MB/s and µs/call). |
| **B3 result drain** | Produce N small result records (N = 1, 10, 64, 1,000) in wasm memory and read them in JS; compare per-record calls vs one batched plane. |
| **B4 state handle** | `std.hot` box state take/put per call vs passing a mutable state buffer; include in W4/W2 design if relevant. |
| **B5 memory growth** | First allocation crossing a 64 KiB page and subsequent view recreation cost. |
| **B6 trap cost/recovery** | Optional diagnostic: trigger a checked bounds trap, measure JS exception + trap decode; do not include in hot paths. |

Report bytes moved per frame for each workload and the boundary share of total time (e.g. call+copy / (call+copy+compute)).

---

## 7. Metrics and definitions

All metrics reported per browser/workload with raw samples saved as JSON.

### 7.1 Execution time
- Inner compute time per workload, excluding fixed setup (preallocated buffers), measured inside the harness with `performance.now()` around a batch of K repetitions; subtract timer overhead measured by an empty loop.
- End-to-end time including boundary copies/reads.
- Normalise: ns per simulation step, µs per query, steps/second; retain absolute ms and wall-clock samples.
- Report median (p50), p95, p99, min, IQR, and outlier count. Use at least 21 samples of ≥ 25 ms per side after ≥ 5 warmups; use ABBA/alternating order (Blood, TS, TS, Blood…) to cancel drift; also randomise start order per run. Requirement: re-run on at least 3 separate sessions/days? At least 3 independent runs on the same machine and report run-to-run variation.

### 7.2 Memory usage
- **Wasm linear memory:** `memory.buffer.byteLength` high-water before/after workload, allocations (`blood_alloc`/free), growth events; note pages never shrink.
- **JS heap:** Chrome `performance.memory`/CDP `HeapProfiler` or Safari equivalent before/after with forced GC between runs; report peak and retained, acknowledging heap measurement noise.
- **Process/browser memory:** optional total RSS/tab memory for large fixtures.
- **Source data footprint:** triangle array bytes and index size; note duplication (three.js geometry + wasm copy) separately from wasm-only harness.

### 7.3 Initialization cost
- Module bytes raw and gzip/brotli; cold download time at throttled network (Fast 3G/4G presets) and warm cache.
- `WebAssembly.compile`/`compileStreaming` time cold and warm; instantiation time; first-call/init time.
- Zone-data upload time for collision fixture (triangles + index build) cold; compare with three.js Octree construction time measured on the same fixture.
- Time to first playable step (existing loading screen + wasm init in sequence vs parallel/fetch-while-parse). Report separately from steady-state frame time.

### 7.4 Communication overhead
- Per-call latency (B0/B1), copy throughput, result drain cost, bytes per frame, allocations per frame (must be zero in steady state for both sides), shape of boundary calls (one batched call per step vs per entity).
- Include boundary cost in all headline comparisons; report inner-only and end-to-end columns so the difference is visible.

### 7.5 Build time and artifact size
- **Blood:** clean build (empty cache, pinned toolchain) wall time; incremental rebuild after one-line kernel change; module size raw/gzip (with same optimisation flags; optionally `--opt z` / `wasm-opt` as separate rows, but headline uses shipping defaults); link time; CI steps.
- **TypeScript:** clean `npm run build` wall time; incremental `vite build`/`tsc --noEmit` after one-line change; production bundle contribution of the equivalent TS module.
- Report machine specs, warm/cold cache distinction, and command lines. Use median of 3 clean and 10 incremental runs; do not compare a warm Blood cache against cold TS cache or vice versa.

### 7.6 Development iteration time
Measurable proxy (scripted, report both timing and manual observation):
- **TS current:** save file → Vite HMR update (for UI/content) or full reload + dev resume snapshot (for runtime) → game ready to interact. Measure from file-write event to a ready signal (e.g. page has loaded zone and first frame rendered); repeat 10 times, report median and range.
- **Blood kernel (projected adapter):** save `.blood` → `blood build ... --target wasm32-unknown-unknown` → browser module reload (and state restore) → ready. Include cold/warm compiler cache; note there is no HMR for wasm today, so a full reload is expected unless a custom loader is written. Measure build-only and build+reload separately.
- **Test feedback:** relevant Vitest test file vs `blood test` for equivalent kernel tests; include a change that is expected to fail then pass.
- Also record developer-visible effort qualitatively: toolchain install, debug loop, number of manual steps.

### 7.7 Correctness gate
- No timing result is valid unless the workload passes parity checks against the TS oracle on every pinned fixture and scripted variant (tolerance defined per workload; exact for IDs/events/flags). Failures fail the whole run and print a diff of the first diverging step.
- Include determinism checks: rerun both implementations in a fresh page/process and compare checksums (catches uninitialised memory/ordering bugs).
- Run a release build and a `--dev` build of Blood; headline uses release (matching shipping). Record any divergence.

---

## 8. Execution protocol

1. Freeze fixtures and record hashes; freeze Aethra and Blood versions; write the harness and both implementations from the same written algorithm description.
2. Verify correctness on small inputs and full fixtures; fix parity until all gates pass.
3. Warm up each side 5 times; run ABBA interleaving per workload; at least 21 timed samples of ≥ 25 ms each. Pin tab visible, no other apps, AC power, consistent thermal state; pause between workloads if needed; discard and rerun if machine throttles (record temperature/power if available).
4. Repeat the full session at least 3 times on different occasions; report per-session medians and overall range, not a single cherry-picked run.
5. Measure build/iteration in a separate scripted pass; keep caches clearly labelled.
6. Save raw JSON + a Markdown summary table with environment header. No conclusions from a single workload or inner-loop number.

---

## 9. Reporting template

For every workload and browser, report:

| Column | Example/definition |
|---|---|
| Workload / variant | W1 open ground, W2 village fixture, etc. |
| TS inner / wasm inner (ms, p50/p95) | Compute only, same algorithm |
| Boundary (ms / %) | Calls + copies + result drain |
| TS end-to-end / wasm end-to-end | Includes boundary; comparable |
| Speedup end-to-end | TS ÷ wasm, with CI/range across runs |
| Correctness | pass/fail + max error |
| Memory | wasm peak bytes, JS retained delta, fixture bytes |
| Init cost | compile/instantiate/upload ms (reported once, plus per-zone upload) |
| Build time | clean/incremental per side |
| Iteration time | save→ready per side |
| Notes | flags, anomalies, browser |

Also report: module size (raw/gzip), production bundle size comparison, and a plain-language verdict: does any workload clear the decision thresholds below after including all costs?

---

## 10. Decision thresholds (pre-registered)

These are proposed thresholds to prevent post-hoc rationalisation; adjust only before running, and record any change with rationale.

A single workload is a viable migration candidate only if **all** hold:

1. **Correctness parity** passes on all fixtures and recorded traces (tolerance ≤ 1e-6 for f32/f64 math where defined; exact for IDs/flags/events).
2. **End-to-end win:** measured simulation+communication time (including boundary) improves by **≥ 20% median and ≥ 15% p95** over TypeScript on the primary browser/reference hardware, or frees **≥ 1.0 ms per frame** in the real frame where that cost is material. Inner-loop speedup alone does not count.
3. **No frame-time regression elsewhere:** overall frame p95 and GC/allocation behaviour do not worsen; no per-frame JS heap growth; steady-state boundary allocations zero.
4. **Startup budget:** added cold download+compile+init is hidden behind the existing loading flow without exceeding a pre-agreed loading-time budget (e.g. ≤ 100 ms added on reference hardware at warm cache / ≤ 250 ms cold on a Fast 3G profile; choose and freeze before run), and module/zone upload does not blow the initial download budget (currently ~40 MB target).
5. **Memory budget:** added wasm linear memory + duplicate fixture data stays within a pre-agreed ceiling (e.g. ≤ 16 MB for collision data on Medium) and does not threaten the ≤ 200 MB GPU memory/8 GB machine constraints.
6. **Workflow cost:** incremental kernel build + reload plus `blood test` loop is acceptable for tuning feel-critical code (e.g. warm incremental build ≤ 2 s and save→playable ≤ 5 s without custom tooling; any custom dev-server work counted separately) and CI time remains reasonable.
7. **Toolchain cost:** Blood compiler + wasm-ld can be pinned and installed reproducibly on all dev machines/CI without new paid services; no blocking wasm correctness bug affects the workload.
8. **Maintenance cost** of the hybrid boundary (loader, ABI drift checks, fallback, parity tests) is accepted by the team.

**If thresholds are not met: keep TypeScript (Option A).** If met for exactly one workload, proceed only to the gated experiment in the architecture proposal, not a broad migration. Never use any single benchmark result as blanket proof for other systems.

---

## 11. Artifacts to produce when run

- Pinned fixture manifest with SHA-256 hashes and extraction script/description.
- Benchmark source tree (TS reference, Blood package, loader/runner, parity tests) — future standalone addition, not production code.
- Raw JSON results per run/session/browser, with environment metadata.
- Summary Markdown report per browser with the §9 table and verdict against §10.
- Notes on anomalies/bugs encountered in Blood (with issue links/version) and deviations from this spec.

No benchmark has been executed as part of this review; all results tables are intentionally absent.
