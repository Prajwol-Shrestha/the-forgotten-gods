# Performance Strategy

**Principle:** performance is a **budget enforced from day one**, not an optimisation pass at the end. Browser players do not own gaming GPUs.

---

## 1. Target hardware & frame rate **[RECOMMENDED]**

**Reference machine: [OPEN], pending your check of Apple menu → About This Mac.**
You said your MacBook is Intel-based. A hardware query run from this session reported a MacBook Air M1. These disagree, and I'm not assuming you have two machines. The reference device stays unlocked until you confirm the model.

**Interim rule: budget for the weaker possibility.** Until the model is confirmed, budgets target **Intel Mac integrated graphics** (Intel Iris Plus / UHD 630 class, 2018–2020 MacBooks). If the machine turns out to be stronger, the same budgets simply leave headroom for the High tier. The reverse mistake (budgeting for an M1 and running on Intel graphics) would force late cuts.

Considerations that apply to any MacBook:
- **Retina displays are a trap.** Native pixel density means about 4× the pixels. Render resolution is **capped** per tier, independent of screen pixel density.
- **Shared memory.** Integrated GPUs share system RAM with macOS and the browser. Keep the game's GPU memory at about **≤ 200 MB** on Medium; KTX2 textures are mandatory.
- **Thermals.** Thin MacBooks (especially fanless ones and Intel models with small fans) throttle under sustained load. Test **20+ minute sessions**, not just the first minute. An optional 30/60 fps cap saves heat and battery.

| Tier | Example hardware | Target |
|---|---|---|
| **Low** | Intel UHD 620/630, Intel Iris Plus (many 2017–2020 MacBooks and laptops) | **30 fps** at about 1280×800 render resolution |
| **Medium** | Intel Iris Xe, Apple M1/M2 base, AMD 680M | **60 fps** at about 1440×900 render resolution |
| **High** | Discrete GPUs, M-series Pro/Max | 60+ fps, higher render scale, extra effects |

**Default for your machine (until confirmed):** if it is an Intel MacBook, it is likely a **Low-to-Medium** device. The slice must then be fully enjoyable at **Low**: 30 fps stable, ideally 45–60 fps in interiors.

**What I need:** model name and year, and the graphics line (e.g. "Intel Iris Plus Graphics 655"), from About This Mac → More Info / System Report → Graphics/Displays.

## 2. Frame budgets (Medium tier, per frame in the village)

| Metric | Budget | Why |
|---|---|---|
| Draw calls | **≤ 150** (hard cap 250) | Draw-call overhead dominates WebGL CPU cost |
| Visible triangles | **≤ 500k** | Integrated GPU vertex throughput |
| Unique materials in zone | ≤ 30 | Fewer shader programs, better batching |
| Dynamic lights | 1 directional (+ ≤ 2–3 small point lights without shadows) | Each light multiplies fragment cost in forward rendering |
| Shadow maps | 1 cascade-ish directional, 1024² (Medium), 2048² (High), off/blob (Low) | Shadow rendering = re-drawing the scene |
| Texture memory | ≤ 200 MB GPU (Medium) | The M1 Air's 8 GB is shared with macOS and the browser |
| JS frame time | ≤ 6 ms | Leaves room for render submission + GC |
| Collision | ≤ 1 ms | Low-poly collision meshes; Octree/BVH queries |
| GC | No per-frame allocation in hot paths | GC pauses cause hitches |

## 3. Techniques

### 3.1 Lighting — the biggest lever
- **Bake lighting** (lightmaps + AO) in Blender for static geometry; dynamic objects get light probes/hemisphere + the single sun.
- **One shadow-casting light**; shadow camera tightly fit around the player (moves with player), limited distance (~30–40 m).
- Low tier: no real-time shadows; blob shadow decals under characters.
- Use `BakeShadows` / `shadowMap.autoUpdate = false` for static shadow-casting where possible.

### 3.2 Draw calls
- Merge static geometry per material in Blender (or at load).
- **Instancing** for repeated props, trees, grass, graves (`InstancedMesh`).
- Texture **atlases/trim sheets** so many objects share one material.
- Avoid per-object unique materials (no cloning materials to tint — use vertex colours or instance colours).

### 3.3 Geometry
- LODs for trees, buildings, characters at distance (three.js `LOD`); impostors/billboards for far trees.
- **Frustum culling** is on by default in three.js — keep bounding volumes correct (skinned meshes!).
- **Fog** + forest boundary hides far geometry and allows short far planes.
- Interior zones: split rooms so off-screen rooms can be hidden (simple portal/visibility by trigger).

### 3.4 Textures
- **KTX2 / Basis Universal** — GPU-compressed, ~4–8× less VRAM than PNG/JPEG decoded.
- Max 1024² for most assets; 2048² only for hero assets on High.
- Mipmaps always; anisotropy 4 (Medium), 8+ (High).

### 3.5 Loading
- Zone-based loading behind a loading screen; **preload** next zone near transitions.
- **meshopt** geometry compression; Brotli on the CDN.
- Lazy-load audio per zone; stream long ambience/music.
- Show progress (asset manifest gives totals).
- Cache: hashed filenames + long `Cache-Control`; optional Service Worker for repeat visits (later).
- **Download budget:** slice initial ≤ ~40 MB; per extra zone ≤ ~20 MB.

### 3.6 Memory
- Dispose geometries, materials, textures on zone unload (our zone loader traverses and disposes; shared assets must not be double-disposed or leaked through caches).
- Track `renderer.info.memory` in the dev overlay; test 5+ zone transitions for leaks.

### 3.7 CPU / React
- No React state updates per frame. `useFrame` + refs.
- Throttle non-critical systems: NPC brains 10 Hz, interaction focus 10–15 Hz, quest evaluation event-driven.
- Animation mixers: stop updating off-screen/distant NPCs; reduce update rate at distance.
- Reuse `Vector3`/`Quaternion` temporaries.

### 3.8 Post-processing
- Medium: tone mapping (ACES/AgX) + fog + subtle vignette (cheap).
- High: + bloom (low-res), maybe SSAO only if measured cheap enough (usually not — prefer baked AO).
- Low: tone mapping only.
- Strain distortion effect: one cheap full-screen pass, active only when needed.

### 3.9 Adaptive quality
- **Quality tiers** (Low/Medium/High) control: DPR/render scale, shadows, shadow resolution, LOD bias, vegetation density, post effects, anisotropy.
- First-run auto-detect via a short benchmark; adapt render scale dynamically within the tier based on measured frame time; user override always wins.
- Optional FPS cap (30/60/uncapped) for laptop battery/thermals.

## 4. Measurement & tooling

- Dev overlay: FPS, frame ms, draw calls, triangles, textures/geometries count (`renderer.info`), JS heap — via our own overlay (or `stats.js`, dev-only).
- Chrome DevTools Performance panel; Spector.js for frame capture.
- **Performance budget checks** per zone at each milestone; regressions are bugs.
- Optional later: automated Playwright run that loads each zone and records `renderer.info` + frame times on CI hardware (relative trends only).

## 5. Browser-specific notes

- Safari: test KTX2 transcoder (WASM) and audio formats; WebGL performance profile differs.
- Firefox: test shader compile hitches; **pre-compile** materials during loading (`renderer.compile`) to avoid first-sight stutters everywhere.
- Background tab: pause the game loop on `visibilitychange`; clamp `delta` (max ~0.1 s).

## 6. Risks

| Risk | Mitigation |
|---|---|
| Kitbashed assets blow budgets (unique materials, high poly) | Pipeline step that reports tris/materials per GLB; budgets enforced in review |
| Lightmap baking workflow is slow/complex | Prototype bake on one building early; fall back to hemisphere + AO textures |
| Shader compile stutter | Pre-compile during loading screens |
| Skinned characters expensive | Cap visible animated characters (~8); distance-based mixer throttling |
| Vegetation overdraw (alpha cards) | Alpha-test not blend; limit density by tier; keep grass short-range |
