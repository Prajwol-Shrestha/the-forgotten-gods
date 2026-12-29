# Blood Feasibility Review — Aethra

**Date:** 2026-12-29
**Scope:** Research only. No production code, dependencies or architecture were changed.
**Aethra basis:** repository at commit `42c2722` (architecture v0.3, greybox vertical slice with Stages 3–8 built).
**Blood basis:** published release **v0.0.26** (2026-12-28) and repository `dev` at `f18aad18` (2026-12-29), plus the public issue tracker as read on 2026-12-29.

**Evidence tags used in this review:**

- **[VERIFIED]** — stated by the Blood documentation/release notes or demonstrated by code and tests in the Blood repository.
- **[EXPERIMENTAL]** — possible with today's Blood, but requires hand-written host code or uses an untested path; not a supported browser integration.
- **[NOT AVAILABLE]** — absent or explicitly unsupported in the version inspected.

**Method note:** the Blood compiler is not installed on this machine (`blood` not found, `wasm-ld` not present), so no Blood module was built or benchmarked during this review. Conclusions about capability come from the official repository, its docs, examples and issue tracker. Performance claims are therefore deliberately not made; the measurement plan is in [`benchmark/BLOOD_BENCHMARK_SPEC.md`](benchmark/BLOOD_BENCHMARK_SPEC.md).

---

## 1. Recommendation

**Keep the current TypeScript architecture for now. Do not start a migration.**

1. **No Aethra system has a demonstrated need for Blood.** The architecture budgets CPU work tightly and throttles or event-drives almost everything: collision has a ≤ 1 ms budget, NPC brains run at 10 Hz, interaction focus at 15 Hz, animation is distance-throttled, and narrative systems react to facts rather than per-frame work. The frame is dominated by WebGL rendering and three.js scene submission, which Blood would not touch. There is no measured frame-time problem that TypeScript is causing.
2. **Blood is genuinely early pre-alpha.** It states no backward compatibility before 1.0 and ships breaking changes every few days (eight releases from v0.0.19 to v0.0.26 in seven days). The ownership checker has documented gaps. Multiple open wasm32 bugs include a release-mode miscompile and allocator/export-size problems.
3. **Browser integration is possible only through a hand-written host boundary.** Blood has no DOM, WebGL, three.js, React, Web Audio or `localStorage` access. It compiles to a freestanding `wasm32-unknown-unknown` module and exchanges numbers and byte buffers through exported functions and linear memory. That is sufficient for a pure compute kernel, but every browser system still lives in TypeScript. There is no JS/TypeScript binding generator and no configurable import module name yet.
4. **The only defensible form is a narrow hybrid, and only after measurement.** A Blood/WASM module is worth considering for pure numeric kernels behind an existing TypeScript interface — collision/ray queries are the best candidate because they are the only simulation cost with an explicit budget. Everything else (runtime, rendering, React, audio, zones, assets, save/storage, narrative logic) should remain TypeScript.
5. **The current architecture already isolates the game from React and three.js well.** Its explicit lifecycles, typed facts, fixed step and narrow `GameApi` mean a future experiment can be inserted behind an interface without touching the rest of the game. That is an argument to preserve the current design, not to rewrite it.

**Suggested decision:** adopt Option A (keep TypeScript) from [`BLOOD_ARCHITECTURE_PROPOSAL.md`](BLOOD_ARCHITECTURE_PROPOSAL.md); approve at most a time-boxed, off-production benchmark (and, if it passes, a single dev-flagged collision-query experiment). Revisit only when the benchmark and the conditions in the proposal are met.

---

## 2. What Blood actually is today

### 2.1 Version and maturity

| Item | Finding | Tag |
|---|---|---|
| Version inspected | v0.0.26, released 2026-12-28; repository `dev` at `f18aad18` (2026-12-29) | [VERIFIED] |
| Maturity | "Early pre-alpha"; README warns it "will change a lot, with no backward compatibility before 1.0" | [VERIFIED] |
| Release cadence | v0.0.19 (Dec 22) → v0.0.26 (Dec 28): eight releases in seven days, each with breaking changes and migrations | [VERIFIED] |
| Safety caveats | Ownership checker "still accepts some unsafe programs"; crypto/TLS unaudited and not to be used in production. Neither is needed by Aethra | [VERIFIED] |
| Platform support | macOS 15+ arm64, Linux x86-64/arm64, Windows x86-64 experimental; wasm32-unknown-unknown built and tested in CI (`ui-preview`) | [VERIFIED] |
| Licence | MIT | [VERIFIED] |

Source: `README.md`, `.github/SECURITY.md`, `releases/v0.0.26.md`, `docs/targets.md`.

### 2.2 Language and standard library features relevant to Aethra

- **Ownership and memory:** compile-time ownership, no garbage collector, no lifetime parameters; affine/move semantics, views, `defer`, `std.hot` boxes for state behind handles. **[VERIFIED]** (`docs/features/ownership-spec.md`, `docs/guide/ffi.md`)
- **Effects/services:** functions declare `needs { Service }` and `fails { E }`; services are provided at the root or replaced in tests (`provide { std.sys.MemFs }`). Services are compile-time resolved, not dynamic dependency injection. **[VERIFIED]** (`docs/guide/effects.md`)
- **Services on `wasm32-unknown-unknown`:** no filesystem, network, environment, clock or sleep. `std.sys.Clock.Live` fails to link on this target; the documented solution is a host-provided `extern service` + a `std.sys.Clock` layer. **[VERIFIED]** (`std/sys.blood`, `docs/guide/ffi.md`)
- **Concurrency:** structured tasks, channels, scopes exist, but on wasm32 tasks run inline/in turn (`Tasks.width() == 1`). A task blocked on a channel that needs another task never returns; threading on wasm32 is not supported (issue #1754; `docs/guide/concurrency.md`; issue #1882). **[VERIFIED]**
- **Data formats / libraries:** JSON, CSV, regex, HTTP, SQL, image/audio codecs and more exist in `std`/`pkg`. Not needed for Aethra's browser boundary, and they increase module size if imported. **[VERIFIED]**
- **Language limitations relevant to porting:** no `String` (use `str`/`Bytes`), no `dyn`, no associated types or generic trait methods, no stored capturing closures, no arithmetic operator overloading, no implicit conversions (`x.to_u64()`), no `Map.iter()`/`Vec.iter()`. Content-heavy TypeScript would need translation or a data boundary. **[VERIFIED]** (`docs/guide/traps.md`)

### 2.3 WebAssembly support

| Capability | Finding | Tag |
|---|---|---|
| Target | `wasm32-unknown-unknown` (`--target wasm32-unknown-unknown --emit cdylib`), freestanding runtime, no WASI imports; `wasm32-wasip1` also builds | [VERIFIED] (`docs/targets.md`, `docs/guide/ffi.md`) |
| Toolchain requirements | A `wasm32` Clang and `wasm-ld`; on macOS normally via Homebrew LLVM/lld or `BLOOD_WASM_LD` | [VERIFIED] (`docs/targets.md`) |
| CI coverage | wasm32-unknown-unknown is tested in CI for `ui-preview`; the benchmark suite builds and runs zero-import wasm modules | [VERIFIED] (`docs/targets.md`, `bench/wasm/README.md`) |
| Module shape | Exports functions and linear `memory`; `--emit cdylib` auto-passes `--export-memory`; freestanding runtime exports `blood_alloc`/`blood_free` when needed | [VERIFIED] (`docs/guide/ffi.md`, `compiler/llvm/body/wasm.blood`) |
| Host imports | Supported via `extern service` + `Ffi { symbols }`, linked with `--allow-undefined`; unannotated imports default to module `env`; the module/field name cannot yet be chosen | [VERIFIED] (`docs/guide/ffi.md`, issue #2904) |
| Zero-import pattern | `pkg/ui/web` and `tools/ui-preview` compile a browser UI surface with **zero wasm imports**; JS calls exports and reads planes from linear memory | [VERIFIED] (`pkg/ui/web/README.md`, `tools/ui-preview/README.md`) |
| Threads | None; `Tasks.width() == 1`, single-threaded only | [VERIFIED] |
| WASM feature set | SIMD128 on by default (can disable with `BLOOD_CPU`), bulk memory, mutable globals, sign extension, saturating conversions | [VERIFIED] (`docs/blood-defaults.md`) |
| Browser `ui` package | `pkg/ui` + `pkg/ui/web` demonstrates a Canvas/WebGPU UI host for Blood `ui.View` apps in the browser; it is a UI library, not general DOM interop, and `ui.app.Runner` has no web window host (#10765) | [VERIFIED] / gap [#10765] |
| Third-party browser game example | `sijanstu/vespera-engine` compiles a zero-import Blood game core to a 66 KB `world.wasm` beside a hand-written raw WebGL2 renderer; it demonstrates the host-polled split but has no three.js/React/audio/save integration or comparative benchmark | [EXPERIMENTAL] — see [`BLOOD_VESPERA_ENGINE_ASSESSMENT.md`](BLOOD_VESPERA_ENGINE_ASSESSMENT.md) |

The repository's own wasm benchmark shows Blood modules smaller than equivalent Rust modules (25–27% gzip smaller across six text/hash workloads, measured with Blood 0.0.18 on 2026-12-22). This is **not** evidence about Aethra, TypeScript, or the tiny kernels Aethra would need, and it is not used as a performance claim here.

---

## 3. Browser interoperability

This is the decisive area. Blood is a sandboxed linear-memory module; the browser page is the host.

### 3.1 How calls cross the boundary

**JavaScript → Blood (verified):**

- `@export("name") pub fn f(...)` exports a function with a C-compatible ABI. Scalars pass directly; `u64` arrives in JS as `BigInt`; `[T]`/`mut [T]` arrive as `(ptr, len)` pairs (both `u32`; use `>>> 0`); `bool` is `0`/`1`; narrow ints are truncated to width. **[VERIFIED]** (`docs/guide/ffi.md`)
- JS allocates scratch memory by calling the exported `blood_alloc(bytes, align)` and frees with `blood_free(ptr, len)`. **[VERIFIED]**
- JS can read/write arguments and results directly through a typed-array view on `memory.buffer`, but views must be recreated after `memory.grow` detaches the old buffer. **[VERIFIED]** (`pkg/ui/web/js/window.js`)
- There is no `JsValue`, no GC object passing, no string conversion layer: strings are UTF-8 `[u8]` slices that the host encodes/decodes. `TextEncoder`/`TextDecoder` stay in JS. **[VERIFIED]** by the ABI and `ui/web` host.

**Blood → JavaScript:**

- **Imported host functions:** declare an `extern service` and link with `--allow-undefined`. A JS function supplied in the instantiation imports object can be called. By default the import module is `env` and the field is the symbol name; Blood cannot yet set a different module/field per import (#2904). This path is used in Blood's own C FFI tests, but is **not** demonstrated as a browser/JS pattern in the repository beyond default `env` semantics. **[EXPERIMENTAL]**
- **Host-polled design (the demonstrated browser pattern):** the module never calls the host. The JS host calls exported `step_*` functions from `requestAnimationFrame`, passes time and input as arguments, and then pulls results by calling `read_*` functions into buffers it allocated in wasm memory (or reads plane views directly). `pkg/ui/web`'s window host does exactly this with zero wasm imports. **[VERIFIED]**
- **Callbacks / indirect functions:** `@indirect fn` and C callbacks exist for native/C FFI, but there is no JS callback bridge, no Promise integration and no event loop inside wasm. A host callback from wasm to JS is only the `env` import path above. **[EXPERIMENTAL]**

### 3.2 Browser subsystem by subsystem

| Browser concern | How Blood can interact with it | Feasibility for Aethra |
|---|---|---|
| **Three.js** | Not directly. Three.js is JS objects and WebGL calls. Blood can only receive/produce plain numeric data (positions, directions, hit distances, IDs) and JS applies it to `Object3D`/`Vector3`/`Matrix4`. | **[NOT AVAILABLE]** as replacement. **Hybrid only** as a compute kernel behind a TS adapter. Passing per-frame transforms through shared buffers is viable but must be batched. |
| **React** | Not directly. React DOM lives in JS. Blood can return discrete results/events through a step function; JS updates the existing `Store`/`GameApi`. | **[NOT AVAILABLE]** as replacement. Keep React and the `GameApi` store in TS. Do not put WASM calls inside React components; drain results in the runtime loop. |
| **Browser input events** | DOM listeners must stay in JS (`Input` class). JS accumulates keyboard/mouse/gamepad state and passes a compact action struct or buffer into `step()`. Pointer Lock and `visibilitychange` remain JS/runtime concerns. | **Hybrid** only as a consumer of normalized actions. Remember mouse look runs per rendered frame, not per fixed step. |
| **Browser audio** | Web Audio nodes, `AudioContext`, `<audio>` streaming and PannerNodes are browser APIs unavailable in wasm. JS would receive sound events/parameters (ID, position, gain) from Blood and play them. | **[NOT AVAILABLE]** as replacement. Keep `AudioEngine` and `AudioSystem` in TS. Audio is event-driven and not CPU-bound. |
| **WebGL** | Blood has no WebGL bindings. Its `gpu` package targets native/wgpu-style backends; a browser GPU host is an open feature request (#11294), not an existing integration. Shaders are GLSL/WGSL in the renderer, not Blood. | **[NOT AVAILABLE]** as replacement. Rendering stays three.js/TS. |
| **GLB asset loading** | Parsing and loading GLB uses `GLTFLoader`, `ImageBitmap`, KTX2/meshopt workers and three.js scene objects. Blood cannot consume them directly. JS would extract flat triangle arrays (positions/indices) for a collision kernel and copy them into wasm memory at zone load; BLAS/textures/materials remain JS. | **Hybrid** only for derived geometry data. Do not parse GLB in Blood; it duplicates the loader and loses the extras/binding pipeline. |
| **Browser storage** | `localStorage`/IndexedDB are JS. Blood can validate/serialize bytes given a snapshot, but JS must read/write storage. Save format, JSON parsing, migrations and UI live in TS. | **Hybrid** possible but pointless at current scale; keep saves in TS to preserve compatibility and tests. |
| **Timers / clock** | No clock in `wasm32-unknown-unknown`. Pass `performance.now()` in; drive simulation from the existing JS fixed-step loop. No `setTimeout`/`sleep` inside wasm on this target. | **Hybrid**; host owns time. This matches Aethra's existing fixed-step accumulator. |
| **Networking / filesystem** | Not available freestanding (WASI only has stdio; WASI filesystem needs preopened dirs, #2684). Aethra does not use them in runtime. | Not applicable. |

### 3.3 Startup, memory, serialization and debugging costs

**Startup cost.** A wasm module must be downloaded, compiled (or stream-compiled), instantiated, and initialised before the first step. Blood produces no special browser bundle: you ship `.wasm` plus a hand-written JS/TS loader. Module size depends on the code and std/packages pulled in; the project's own six-workload benchmark module is ~228 KB raw / ~70 KB gzip for speed (Blood 0.0.18), but a small kernel would be much smaller and **must be measured**. Cold compile time, instantiation and initial data upload (e.g., collision triangles) are benchmark metrics, not assumptions. In Aethra, startup already has a loading screen, so a module could be fetched/compiled during it, but first-input latency and loading-bar accuracy must be tested. Also note issue #8224: a cdylib currently keeps every `@export` in the package, so unused exports can bloat the module (2 KB → 107 KB in the reported case).

**Memory ownership and lifecycle.**

- Blood's compile-time ownership gives deterministic cleanup inside wasm; there is no GC in wasm. JS objects still have GC and any data copied into JS arrays creates garbage unless reused. **[VERIFIED]**
- Wasm linear memory is 32-bit, grows in 64 KiB pages and **never shrinks**. A module that accumulates buffers/state holds peak memory for the page lifetime even after `blood_free` (pages stay allocated). **[VERIFIED]** by wasm semantics and `compiler/llvm/runtime/wasm.blood` page growth.
- Host-allocated scratch via `blood_alloc` must be freed by the host; state kept between calls must live in `std.hot` boxes behind opaque `u64` handles or in a `mut` state struct passed each call. `pkg/ui/web` uses `std.hot` and treats a wasm trap as fatal to that instance (reopen required). **[VERIFIED]** (`tools/ui-preview/frame.blood`, `pkg/ui/web/js/window.js`)
- Duplicate memory is a real cost for hybrid collision: three.js keeps geometry in GPU/JS memory; the flat triangle copy for wasm is a second copy in linear memory. For low-poly collision meshes this may be acceptable, but must be measured against the ≤ 200 MB GPU / weak-laptop budgets.

**Serialization overhead.** Every crossing is manual. A struct crossing the ABI is a `@repr(C)` layout or parallel arrays; JS must match byte offsets (as `pkg/ui/web/js/abi.js` does, with an `abi_check.js` drift test). There is no automatic packing/unpacking. For a per-frame batch (e.g., 1 player state + 64 query results), this is small if batched; for per-entity or per-fact calls it becomes death by a thousand calls and allocations. Strings add encode/copy/decode. The benchmark spec therefore includes boundary and copy cost as first-class metrics.

**Debugging.** Native `blood test` has a strong story: VM and native execution, seeded/property tests, shrinking, `--trace`, `--replay`, `--slowdown`, `blood profile`, `blood bench`. Native traps print source context. For wasm in the browser, the demonstrated story is thinner: `std.debug`/`dbg` is silent on wasm; `blood build --target wasm32-*` accepts sanitizer flags it cannot use (#6863); wasm release builds have had miscompiles (#4424); and browser debugging relies on `pkg/ui/web/js/trap.js` decoding `__blood_last_trap_ptr()` after a `WebAssembly.RuntimeError`, plus browser DevTools. Source-level stepping/source maps for wasm are not documented in the repo; treat them as **not verified**. Issue #2096/#2913 confirm the JS/TS bindings and host tooling are still open work. Testing a Blood kernel inside Aethra would need a custom Node/browser harness (the repo has `bench/wasm/run.mjs`, `tools/ui-preview/replay.js` as templates, not a reusable browser test runner).

**Known wasm bugs and limitations open at review time** (public issue tracker, 2026-12-29):

| Issue | Impact |
|---|---|
| #4424 | wasm32 release builds miscompile `(x << a) >> b` on `u16` elements under default SIMD (LLVM bug); dev/opt-s/native unaffected. Correctness gate required for any Blood kernel. |
| #11135 | `@c_symbol` wasm32 link failure and freestanding `--cdylib` arena leak after caught traps. |
| #3834 | Small wasm allocations up to 5× slower when 64-byte leftovers accumulate. |
| #8224 | cdylib keeps every `@export` in the package, including unreachable ones; large size bloat. |
| #3298 / #10103 | `--opt s` ignores `@inline` since 0.0.21 (up to 18% slower on wasm32); `--opt z` ignores `@inline(always)`. |
| #5642 | String literals passed to functions are rebuilt on the stack at each call. |
| #2904 | Cannot specify wasm import module/field names; default `env.<symbol>`. |
| #2096 / #2913 | No generated JS/TS bindings or host interface checks. |
| #1754 / #1882 | No wasm threads; tasks run in turn and can deadlock the page on channel waits. |
| #10765 / #2380 / #9066 | `ui.app.Runner` has no web window host; page↔app messaging is open; browser `Surface` example docs missing. |

None of these by themselves makes Blood unusable for an experiment; together with pre-alpha status and no backward compatibility they make a production migration premature.

---

## 4. Testing, tooling and workflow

| Area | Finding | Implication for Aethra |
|---|---|---|
| Unit/property testing | `blood test` (VM or native), seeded tests with shrinking, `verify.property`, model checking, service replacement, `@budget` asserts | Strong for a pure Blood kernel, but separate from Vitest; outputs must be cross-checked against TS oracle. |
| Wasm test execution | No built-in browser runner; repo uses Node scripts (`bench/wasm/run.mjs`) and a preview/replay JS script. Wasm `dbg` is silent; trap decoder exists. | Need a custom test + harness in Node and the browser; extra maintenance. |
| Build workflow | `blood build ENTRY --target wasm32-unknown-unknown --emit cdylib -o out.wasm`; needs `wasm-ld`; compiler caches in `~/.cache/blood`; no Vite plugin, no HMR for wasm, no npm integration | Two toolchains (Vite/TS + Blood/LLVM). Module changes require rebuild + page reload or custom dev server reload; state can be snapshotted via existing dev resume, but module swap is not HMR. |
| Tooling | Compiler CLI, formatter/linter, language server, VS Code/Zed/Neovim/Sublime support; incremental `check` | Mature-looking developer surface, but pre-alpha API churn means project migrations. |
| Performance tools | Native `blood profile`/`bench`; no documented browser wasm profiling integration beyond browser DevTools | Execution benchmark in browser is required for decisions. |
| Dependency/build policy | Aethra ships `three`, `react`, `react-dom` only and Vite/TS/Vitest dev tooling; Blood would add a native toolchain requirement to every dev machine and CI | Must be weighed against project principle "few dependencies". |
| Debugging failures | Trap poisons a `ui.web` surface; app must close/reopen; example decoder is plain JS | Need recovery policy if used in production: a trap mid-session would need state rehydration or fallback. |

---

## 5. Evaluation of Aethra systems

Recommendation key: **TS** = remain TypeScript; **Hybrid candidate** = only after benchmark; **Hybrid** = TS orchestrates, Blood could compute a subset.

| System (current location) | What it does today | Recommendation | Why |
|---|---|---|---|
| **Game runtime** (`game/runtime.ts`, `engine/loop.ts`) | Owns scene, renderer, input, fixed-step loop, mode machine, zone load/unload, `GameApi`; creates systems in order | **TS** | It is orchestration over browser APIs, three.js, async zone loading and React. Wasm has no event loop, clock, DOM or promises. Moving it would require reimplementing all host coordination and add latency; no compute benefit. The runtime should *host* any wasm kernel, not become one. |
| **Player movement** (`game/player.ts`, `game/controller.ts`) | Input → camera-relative intent → kinematic floating capsule steering, ground probes, wall push-out, dodge; fixed 60 Hz; interpolation in render | **TS now; Hybrid candidate only bundled with collision/queries** | Steering math is small (a few sin/cos/exp per step). The real work is collision queries each step. Moving steering alone crosses the boundary for trivial savings; moving controller requires moving collision world and query data. Keep input, interpolation, visuals and animation in TS regardless. |
| **Collision** (`engine/collision.ts` + `controller.ts`) | Builds three.js Octree from `COL_*`; 5 ground rays, capsule contact push-out, LOS and camera rays, surface lookup | **TS now; best Hybrid candidate** | Pure geometry on fixed data: raycast, capsule-vs-triangle contact, ground footprint, box tests. The only system with an explicit ≤1 ms budget. But today it is a thin wrapper over three.js Octree/Capsule; a Blood version needs its own spatial index and triangle copy, built and synced per zone. Benchmark first; only if it beats TS including boundary/startup cost. |
| **Camera** (`game/camera.ts`) | Per rendered frame: mouse look, pivot smoothing, spring arm with 5 rays, shoulder, FOV/mode blends, first-person, inspect orbit | **TS** | Runs at display rate and must respond to mouse immediately; dominated by three.js camera state and a handful of rays. Only the ray queries could delegate to a hybrid collision service; moving the rig itself adds boundary calls per frame for small math and loses direct three.js access. |
| **Interaction** (`game/interaction.ts`) | Registry from zone binder; every 4 steps scores nearby interactables by angle/distance, LOS ray, hysteresis, prompt; opens inspect/read/use/talk | **TS** | Dozens of candidates at 15 Hz; scoring is simple arithmetic. Depends on facts conditions, camera/three.js, input, UI panels, camera inspect/rig and use callbacks. Moving it fragments orchestration and content access for little work. Could call hybrid collision rays if collision moves. |
| **NPC behaviour** (`game/dialogue.ts` `NpcSystem`, `DialogueRunner`) | 5 village NPCs, placed by fact rules, look-at smoothing, personal space, barks, dialogue state machine; 10 Hz placement | **TS** | Tiny workload: 5 entities, mostly stationary with look-at and occasional placement. Deeply coupled to content data, facts, three.js groups/mannequins, dialogue UI and event bus. Porting would force serializing content/facts/events and lose TypeScript content typing. Revisit hybrid only if NPC count/density rises greatly and profiling proves cost. |
| **Investigation and Echoes** (`game/investigation.ts`, `game/echo.ts`, `game/puzzles.ts`) | Clues/conclusions/evidence board, journal, Echo hold-to-activate, tableau, strain decay, puzzles and ending actions | **TS** | Event-driven narrative logic, typed content and React/UI integration; trivial per-step cost (strain decay and timers). Correctness and content iteration speed matter more than speed. Strain's hard guardrail (never touches facts) is easy to audit in one language. Keep TS. |
| **World-state management** (`game/facts.ts`, `game/events.ts`) | Flat typed fact registry, condition evaluator, change events, snapshot/restore, validation | **TS** | Central source of truth read/written by TS systems, save, content and UI. Operations are small and chatty; crossing the boundary per `get`/`set`/event would be slower and far more complex than the work itself. One implementation avoids two truth stores. Could benchmark condition evaluation as a pure kernel, but migrating it is not recommended. |
| **Zone management** (`game/session.ts`, `game/zoneLoader.ts`, `engine/level.ts`, `engine/assets.ts`) | GLB download/parse, validation of hook names, binding to systems, lightmaps, merging, collision build, disposal, preload, failure handling | **TS** | Deeply dependent on three.js, browser async loading, DOM loading state, KTX2/meshopt decoders and the asset cache. Blood has no browser file/network/decoder access. The only Blood-relevant step is exporting flat collision triangles to a kernel; rest stays TS. |
| **Audio** (`engine/audio.ts`, `game/audioSystem.ts`) | Native Web Audio, buses/muffle/ducking, streamed `<audio>` beds/music, decoded buffers, spatial emitters, footsteps by surface, ambience triggers | **TS** | A browser API system with autoplay policies, streaming elements, timers and async decode. Not CPU-bound. Blood cannot own nodes and would only emit sound events; moving logic there would add a boundary to save no measurable time. Keep TS. |
| **Rendering** (`engine/renderer.ts`, `post.ts`, `sky.ts`, `heightFog.ts`, `grade.ts`, `surfaces.ts`, `zoneLoader.ts` materials) | Three.js WebGL2 renderer, lighting, shadows, baked lightmaps, post pass, custom shaders, merging/instancing | **TS + GLSL** | Rendering is JS/WebGL driver work. Blood has no WebGL/Three.js bindings and a WebGPU browser host for Blood GPU code is only a feature request (#11294). Moving anything here means writing a rendering engine; no benefit. |
| **Save/load** (`game/save.ts`, `game/session.ts`) | Envelope, checksum, schema versions, migrations, fact validation, slots with backup, localStorage, import/export | **TS** | Rare, small, high-trust operations tied to JSON and browser storage. A wasm checksum/validation kernel would save microseconds and create two implementations of a compatibility-critical format. Keep TS. |
| **React interface communication** (`ui/*`, `GameApi`, `ui/store.ts`) | Read-only stores → `useSyncExternalStore`; typed commands queued to game; React never in frame loop | **TS** | React/DOM is JS-only. If hybrid logic is introduced, keep `GameApi` unchanged: TS runtime drains wasm results into existing stores and feeds queued commands into wasm at step start. Never expose wasm handles/memory to React. |

**Overall pattern:** the parts of Aethra that are pure computation are small or already cheap; the parts that are large are browser/three.js/React/content integration that Blood cannot own. This is the classic shape where a hybrid only pays if one numeric kernel is genuinely hot and has a batchable boundary.

---

## 6. Performance: what is known and what is not

**Known facts:**

- Aethra's frame budget targets JS frame time ≤ 6 ms and collision ≤ 1 ms on Medium, with zero per-frame allocation in hot paths; simulation is fixed 60 Hz and heavily throttled by design (`docs/PERFORMANCE_STRATEGY.md`).
- Production JS was 811 KB raw / 215 KB gzip at the Stage 2 test, mostly three.js (`docs/TECHNICAL_ARCHITECTURE.md` §23.4). B1 added ~90 KB JS (`docs/benchmark/B1_RESULTS.md`).
- The rendering GPU pass is milliseconds (B1: ~3.5 ms GPU added by lighting/post at 1440×900 on an M1; total ~8 ms in the street shot). Simulation/collision are a small fraction of the frame.
- Blood's published wasm size/speed comparisons are against **Rust** for text/hash workloads, produced by Blood's own benchmark harness. They say nothing about Blood vs TypeScript on Aethra's math, and they do not include JS↔WASM boundary costs or browser startup. They are explicitly not used as evidence here.
- V8/JSC optimize numeric TypeScript very well, and Aethra's hot loops are small, reuse vectors and avoid allocation. Wasm's advantages are strongest for large allocation-free numeric loops and heavy algorithms, not for five NPCs or a few dozen distance checks. This is a prior to test, not a result.

**What must be measured before any conclusion:** equivalent implementations, identical inputs and the real boundary (batch in/out, memory copies, startup, build/iteration time). The full protocol is in [`benchmark/BLOOD_BENCHMARK_SPEC.md`](benchmark/BLOOD_BENCHMARK_SPEC.md). Until it runs, the honest statement is: **Blood may be faster at the inner arithmetic, but no one has shown that the arithmetic is a bottleneck, or that the speedup survives the boundary and added workflow cost.**

---

## 7. Summary against the research questions

| Question | Answer |
|---|---|
| Current version and maturity? | v0.0.26, early pre-alpha, no backward compatibility before 1.0, breaking releases every few days, ownership gaps acknowledged. |
| WebAssembly support? | Real and CI-tested for `wasm32-unknown-unknown` cdylib; freestanding, single-threaded, SIMD128 on by default; needs wasm-ld. |
| Browser interoperability? | Via hand-written JS host only: exported functions + linear memory (verified pattern in `ui.web`), optional `env` imports (experimental for JS); no DOM/WebGL/React/Audio. |
| JavaScript interoperability? | Numeric/byte ABI, manual serialization, scratch alloc/free, views refreshed after grow, BigInt u64; no binding generator, no JS objects/callbacks/Promises. |
| Memory ownership/lifecycle? | Compile-time ownership, no GC inside wasm; linear memory grows and never shrinks; host must free scratch and manage opaque state handles; traps poison instances in the demonstrated host. |
| FFI? | Strong C ABI story (`extern service`, `@export`, `@c_fn`, `@repr(C)`, headers); wasm imports work but module naming is not configurable yet (#2904). Not needed for a polling kernel. |
| Async/event handling? | Structured tasks exist but run in turn on wasm (`width() == 1`); channels can block forever (#1882); no host event loop, no threads; host must poll/call `step()` from rAF and supply time. |
| Testing/debugging? | Strong native tests/property/model tools; browser wasm testing/debugging is hand-written harnesses + trap decoder; `dbg` silent on wasm; open wasm miscompile/leak bugs. |
| Tooling/build workflow? | Separate native toolchain, no Vite/npm/HMR integration; incremental compiler cache; editor support exists. Additional CI/dev-machine requirement. |
| Limitations/known bugs? | Pre-alpha churn, ownership gaps, no wasm threads, allocator regression, cdylib export bloat, opt-s/opt-z regressions, miscompile #4424, no JS binding generation, no browser GPU/UI runner for complete apps. |

---

## 8. Documents produced

- [`docs/BLOOD_FEASIBILITY_REVIEW.md`](BLOOD_FEASIBILITY_REVIEW.md) — this review.
- [`docs/BLOOD_ARCHITECTURE_PROPOSAL.md`](BLOOD_ARCHITECTURE_PROPOSAL.md) — options A/B/C and migration strategy.
- [`docs/benchmark/BLOOD_BENCHMARK_SPEC.md`](benchmark/BLOOD_BENCHMARK_SPEC.md) — benchmark specification.
- [`docs/BLOOD_RISKS_AND_OPEN_QUESTIONS.md`](BLOOD_RISKS_AND_OPEN_QUESTIONS.md) — risk register and unresolved questions.
- [`docs/BLOOD_VESPERA_ENGINE_ASSESSMENT.md`](BLOOD_VESPERA_ENGINE_ASSESSMENT.md) — assessment of the `vespera-engine` Blood/WASM + WebGL2 prototype and what it does and does not prove.

No production source, dependencies, save formats or existing systems were modified.
