# Benchmark B1: lighting, sky, fog and grade baseline

**Status: built, awaiting your review (D-54 c).** B2 (the longhouse) does not start until you approve.

Applied to the **existing greybox village and sanctuary**, so the before/after shows how much of the gap lighting alone closes. Nothing about geometry or textures changed.

## What changed

| Technique (review §3) | Implementation | New dependency? |
|---|---|---|
| R1 HDRI environment lighting | Poly Haven *Rural Winter Roadside* 1k (CC0, 1.6 MB) → PMREM → `scene.environment`; reduced inside interior volumes (no baked occlusion yet) | No (three `HDRLoader`, `PMREMGenerator`) |
| R2 Tone mapping + grade | AgX instead of ACES; per-zone **grade as data** (lift/gamma/gain, contrast, saturation, split toning) → generated 3D LUT → `LUTPass` | No |
| R3 Anti-aliasing | SMAA (`SMAAPass`). 4× MSAA was measured and rejected (below) | No |
| R4 Sky dome | One-draw gradient dome with sun glow and faint cloud streaks; horizon matches the fog | No |
| R5 Height fog | three's fog chunks patched once: exponential fog integrated along the view ray, densest at the lake/ground level; plain linear fog still available (sanctuary) | No |
| R9 Warm vs cold | Low dusk sun (19°, south-west, warm), cool sky light and shadow tint, pooled warm point lights (2, fixed count) placed in the nearest interiors with a gentle flicker | No |
| R11 Finish | Vignette + very light film grain | No |
| Tooling | Dev benchmark: 5 fixed shots, fixed 1440×900, GPU timer queries; dev panel A/B toggles | Dev only |

All settings live in `src/content/zones.ts` (`look`). The village and the sanctuary run the **same pipeline with different data**: no per-object tweaks. That's the repeatability evidence for this stage.

## Before / after (1440×900)

| Shot | Before | After |
|---|---|---|
| Street | ![](b1/street-before.jpg) | ![](b1/street-after.jpg) |
| Village | ![](b1/village-before.jpg) | ![](b1/village-after.jpg) |
| Forest edge | ![](b1/forest-before.jpg) | ![](b1/forest-after.jpg) |
| Mound | ![](b1/mound-before.jpg) | ![](b1/mound-after.jpg) |
| Hall interior | ![](b1/hall-before.jpg) | ![](b1/hall-after.jpg) |

## Performance (measured on this machine: MacBook Air M1, 7-core GPU, Chrome 156 / ANGLE Metal)

GPU time via `EXT_disjoint_timer_query_webgl2`. Background GPU load (the Claude app, the browser UI) makes medians noisy (the same view read 5–14 ms in one run), so cost comparisons use the **10th percentile** of 60 frames, alternated three times.

**Street shot, 1440×900:**

| Configuration | GPU ms (p10, 3 runs) | Delta |
|---|---|---|
| No post (scene + IBL + fog + sky) | 4.21 / 4.24 / 4.72 | — |
| + tone map, grade, vignette/grain | 5.64 / 5.68 / 5.81 | ≈ +1.5 ms |
| + SMAA (full B1) | 7.68 / 8.46 / 7.79 (another run 6.57–6.68) | ≈ +1.0–2.1 ms |
| 4× MSAA instead of SMAA | 10.79 / 11.08 / 11.10 | ≈ +5–6 ms: **rejected** |

**Whole benchmark, median GPU ms (noisy, indicative only):**

| Shot | Before | After B1 |
|---|---|---|
| Village | 6.94 | 8.71 |
| Street | 7.16 | 8.23 |
| Forest | 4.90 | 8.10 |
| Mound | 4.18 | 7.88 |
| Hall | 6.21 | 8.39 |

**Other costs:**
- Draw calls: unchanged scene draws, +4 full-screen passes (village 106).
- Triangles: +~1k (sky dome).
- Shader programs: 25 → 37.
- Textures: 23 → 32 (environment map, LUT, SMAA lookups).
- Extra GPU memory at 1440×900: about 35 MB for render targets plus a few MB for the environment map.
- JS bundle: +90 kB.
- CPU submit time: unchanged (1–2.6 ms).

**Reading:** the full B1 chain costs about **3.5 ms GPU at 1440×900 on this M1**. A frame totals about 8 ms against a 16.6 ms (60 fps) budget, leaving room for B2–B4 content on *this* machine. Tier budgets stay **provisional** until you confirm the reference Mac (O-01).

## What B1 does not fix (asset problems, by design)

- **Faceted terrain:** the low sun exposes flat-shaded 2.5 m terrain triangles (forest shot). First item of B3 (smooth normals + terrain blend material).
- Stacked-cone trees, box-headed placeholder NPCs, the mannequin, flat log textures, floating road slabs.
- **Interiors are dark and flat:** no baked occlusion or bounce yet, and warm lights sit at the room's centre, not at a hearth. B2 brings lightmaps and real hearth anchors (`LIGHT_` empties from Blender).

## Decisions for you

1. **Approve B1 as the lighting baseline**, or ask for changes. Grade and mood are easy to retune; they're data.
2. **Confirm the reference Mac (O-01):** this machine is a MacBook Air M1 with a 7-core GPU and 8 GB.
3. Go-ahead for **B2: one procedurally generated longhouse + KTX2 texture pipeline**, which proves three different houses from one kit.
