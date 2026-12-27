# Benchmark B3 (snow, trees, rocks, props): in progress

B2 (the longhouse) is not started yet. B3's first item was the defect the B1 low sun exposed, and it's a pipeline-wide standard, so it went first.

## Done (2026-12-27)

| Change | Where | Effect |
|---|---|---|
| **Smooth-shading standard**: every exported mesh is shaded smooth; edges sharper than 50° stay hard | `tools/greybox.py` `smooth_shading()`, applied before the `.blend` save (the lightmap bake re-exports from it) | Terrain drifts, logs, rocks and pine tiers no longer facet. Box corners stay crisp. The village GLB shrank from 1656 to 923 kB (shared vertices) |
| Terrain grid 2.5 m → 1.25 m | `build_village.py` `terrain()` | Drift detail is resolved instead of aliasing into ridges |
| Pine tiers 9 → 12 segments | `build_village.py` `crown()` | Rounder silhouettes |

**Captures:** `b3/*-smooth.jpg`. Compare with `b1/*-after.jpg`; the forest and mound shots show it best.

**Cost (this M1, 1440×900, GPU p10):** 5.7–6.8 ms across the 5 shots, unchanged from B1 within noise. Triangles rose from about 191k to about 270k; draw calls are unchanged.

## Done (2026-12-27, second pass)

| Change | Where | Effect |
|---|---|---|
| **Photo-card firs** replace stacked cones: crossed branch cards from the CC0 Poly Haven `fir_tree_01` twig atlas, outer sprays, baked occlusion in vertex colour, authored canopy normals; alpha-tested, hidden until textures load | `build_village.py` `fir_mesh()`, `surfaces.ts` `FOLIAGE` | The forest reads as real needles. Four variants, about 10 m |
| **Culled static merging**: merge buckets are per material *and* per 48 m cell | `zoneLoader.ts` `mergeCell()` | Frustum and shadow culling work again (drawn triangles fell from 569k to 234–405k per shot when the firs arrived) |
| **Trodden paths painted into the terrain** (road, forest path, well square, cart ruts) as a vertex-colour mask on the snow; the 48 m road slab is gone | `build_village.py` `trodden()`, `surfaces.ts` `terrain` | No floating slabs. Reads clearly from above, subtly at eye level, as packed snow should |
| Fix: Blender wrote a blank `COLOR_0` (export_all_vertex_colors defaults on), so vertex colours never reached the GPU, including the firs' occlusion | `greybox.py`, `bake_lightmap.py` | Regression test on every zone (`assets.test.ts`) |

**Captures:** `b3/*-firs.jpg`, `b3/paths-top.jpg`, `b3/firstperson-*.jpg`.

**Cost (M1 Air, 1440×900, whole frame incl. shadow and post passes):** 77–191 draw calls, 291k–455k triangles across the six shots. GPU time was **not** re-measured: the app window was hidden, so the browser throttled rendering (timings meaningless). Re-run `__bench.run()` with the window visible. The zone triangle guard was raised to a provisional 300k (D-54 e).

## Next in B3

1. An impostor LOD for distant firs (the main triangle cost) and per-tree instancing.
2. Slope-based exposed earth/rock on the terrain (the trodden mask covers paths only).
3. Rock scans (CC0 photogrammetry) to replace the displaced icospheres.
4. Props kit (fences, woodpiles, carts, drying racks), all per-region data (D-55).
