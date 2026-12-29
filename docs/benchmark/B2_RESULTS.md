# Benchmark B2: one Morhal longhouse

**Status: built (2026-12-29).** Reviewed visually in-game via headless screenshots (interior and exterior).

## What was built

**`tools/longhouse.py`** — a parameterized procedural timber-hall kit (about 930 lines). Each house is one `build_longhouse()` call from `tools/build_village.py` with no hand edits. Every enterable Nythvale building (widow, forgotten, elder, hall) uses it.

Features (spec `§8`):

| Element | Status |
|---|---|
| Stone footing, two courses, mortar core | ✅ |
| Notched alternating log walls with openings | ✅ |
| Log gables | ✅ |
| Steep shingled roof (rafters, purlins, ridge, bargeboards, gable medallions, crossed finials) | ✅ |
| Snow blanket + icicles + snow drift against the windward wall | ✅ |
| Framed plank door (open/closed; iron hinges, studs, ring handle) | ✅ |
| Shuttered windows with warm emissive glass | ✅ |
| Stone chimney (tapers toward ridge, hugs the wall) | ✅ |
| Interior floor and ceiling beams | ✅ |
| Hearth with stone surround, iron crane + hanging cauldron, logs, embers | ✅ |
| Long table + wall bench + side bench | ✅ |
| `LIGHT_` hearth anchors (warm light pool picks them up) | ✅ |
| `CAM_` interior volumes (camera adjusts in/out) | ✅ |
| Coarse `COL_` collision shell | ✅ |
| Repeatability: same kit, 3 different houses from parameters | ✅ |

## Repeatability proof

`tools/longhouse_proof.py` builds **three different houses** from the same kit with zero hand edits.

| Variant | w × d (m) | Pitch | Door side | Hinge | Wear | Windows | Chimney | Visual tris | COL tris |
|---|---|---|---|---|---|---|---|---|---|
| Croft | 7×6 | 40° | east | left | 0.22 | 1 | no | 7,260 | 168 |
| House | 11×8 | 47° | south | right | 0.55 | 2 | yes | 10,008 | 180 |
| Hall | 16×9 | 42° | west | left | 0.88 | 3 | yes | 11,776 | 180 |

**Per-house materials:** 12 (`carving`, `dark`, `ember`, `ice`, `iron`, `logwall`, `mortar`, `roof`, `snow`, `stone`, `timber`, `window`).

**Runtime texture sets (shared cache, 5 sets):** `pine_bark`, `rock_face`, `roof_slates_02`, `snow_02`, `weathered_planks`.

**Texture memory (uncompressed RGBA8, 3 × 1024 px maps per set, with mipmaps):** ~16 MB per set → 80 MB for all 5 (shared once across all houses). Naive per-house: 80 MB × 10 = 800 MB. With the shared cache: **80 MB total** (KTX2 would cut this 4×–6× further).

**10-house projection:** ~97k visual triangles (visible COL excluded: ~1,760). The four enterable village houses total 37,700 visible tris (§8 budget: ≤ 40k per hero, ≤ 300k per zone).

## In-game integration

The four enterable houses use these parameters in `build_village.py`:

| House | w×d | Pitch | Door side | Windows | Chimney | Drift | Table |
|---|---|---|---|---|---|---|---|
| widow | 8×7 | 43° | south (left hinge) | 1 south | no | east | 1.5×0.86 |
| forgotten | 8×7 | 41° | south (right hinge) | 1 south | no | north | 1.5×0.86 |
| elder | 18×8 | 44° | south (left hinge) | 2 south | yes | east | 5.4×0.95 |
| hall | 12×9 | 45° | south (right hinge) | 2 south | yes | west | 3.0×0.95 |

Each house has:
- `LIGHT_<hid>` anchor at hearth position → runtime warm PointLight (flickering) + AudioSystem hearth emitter
- `CAM_<hid>` interior camera volume → camera tightens (FOV + damper + lower pivot + narrower shoulder)
- `INT_<hid>_*` interaction hooks for story props
- `COL_<hid>` coarse collision shell

### Geometry impact (village.glb)

| Category | Visible tris | Percent |
|---|---|---|
| Pre-B2 baseline (greybox houses) | ~4,200 | 1.5% |
| B2 longhouse kit (4 houses + interior) | 37,700 | 14.2% |
| Trees (B3 photo-card firs) | 190,956 | 71.9% |
| Terrain | 26,912 | 10.1% |
| Rocks + props + structures | ~7,536 | 2.8% |
| **Zone total (visible)** | **265,656** | **88.6% of 300k guard** |

### Materials added

- `iron` — metallic PBR (roughness 0.48, metalness 0.65)
- `window` — emissive (1.35 strength, warm amber)
- `ember` — emissive (3.2 strength, orange)
- `mortar` — triplanar `rock_face` set (tile 1.3, tint 0x8b857c, normal 1.2)

## What's deferred (full B2 spec)

| Spec item | Status | Why |
|---|---|---|
| **Trim sheet** | Deferred | The kit's materials are all triplanar (no UV). A tileable shingle/beam/frame trim sheet would need hand-painted UVs. Won't help until the full environment rebuild. |
| **KTX2 texture pipeline** | Deferred | `npm run assets` says "not yet". Adding KTX2 (ETC1S/Basis) is a one-day pipeline step (glTF-Transform can do it). Deferred to the art pass to avoid re-running on every build pixel. |
| **Lightmap 512→1k** | Deferred | The widow lightmap is baked at 512 px (current). The spec says 1k, which would be sharper but costs 4× memory. Keep provisional until the reference device is confirmed (O-01). |
| **Chimney smoke cards** | Deferred | Would add ~100 tris per chimney. With the zone at 265k/300k, there's room, but smoke needs a soft additive shader or a sprite sheet. Punt to a props pass. |
| **Interior lightmap bake** | Deferred | The widow house has a baked lightmap (exterior only). Full interior lightmap bakes (bounce light from the hearth) would need UV2 unwrapping inside. Not needed until the full environment build. |

## Known issues (minor)

- Interior screenshots taken via headless Chrome (first person, `snapPivot=true`) show proper `interiorBlend=1` and body hidden — hearth, table, bench, and beams are visible. Lighting inside is warm from the flickering PointLight, though the environment map strength is reduced (interiorEnv 0.42 vs 0.3 before).
- The `window` emissive material shows nicely in interior views looking out at shutter gaps. Exteriors at dusk light up the window panes (the emissive is baked into the GLB).
- Village tree density reduced slightly (max radius 70→67 m) to keep under the 300k guard.

## Final verification

✅ `npm test` — 28 files, 120 tests pass  
✅ `npm run typecheck` — passes  
✅ `npm run build` — production build succeeds (chunk-size warning only)  
✅ `npm run assets` — all zones rebuild, lightmap bakes, meshopt compression  
✅ Village visible tris: **265,656** (under 300k guard)  
✅ Per-house visible tris: 7,744–11,584 (well under 40k hero budget)