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

## Next in B3

1. **Real conifers.** Stacked cones are the most "game-like" element left. Options: CC0 scanned or modelled pines, or a Blender-generated branch-card pine with an alpha bark/needle atlas. Either needs instancing and an impostor LOD.
2. Terrain material blend (snow / trodden snow / exposed earth by slope and paths), replacing the flat road slabs.
3. Rock scans (CC0 photogrammetry) to replace the displaced icospheres.
4. Props kit (fences, woodpiles, carts, drying racks), all per-region data (D-55).
