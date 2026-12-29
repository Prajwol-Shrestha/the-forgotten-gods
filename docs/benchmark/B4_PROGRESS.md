# Benchmark B4 (traveller): built with real CC0 clothing

## Milestone change (2026-12-29)

The body-derived garment shells are replaced by real MakeHuman CC0 clothing assets
from the `suits02_cc0` pack, fitted to the MPFB2 body via its `HumanService.add_mhclo_asset`
pipeline. The traveller now wears identifiable clothing with photographic PBR textures.

### What changed

- **`tools/build_traveller.py` rewritten** (~350 lines): loads the MPFB2 body + `game_engine`
  rig, retargets 5 UAL clips per bone, then loads four CC0 MakeHuman clothes via mhclo:
  - `rehmanpolanski_viking_tunic` — grey-blue short-sleeve tunic with belt (3,612 tris after decimate)
  - `rehmanpolanski_viking_pants` — brown wrap leggings (1,526 tris)
  - `rehmanpolanski_viking_boots` — tall laced leather boots (1,896 tris)
  - `donitz_monk_robe_hood` — cloth hood covering head and neck (3,062 tris)
- **Scarf** — generated shell over lower face (1,995 tris), shrinkwrapped to the body for
  drape, covers everything below the eye band.
- **Body trims:** only hands and eye band faces kept; everything under the clothes or scarf
  is deleted (~13.5k → 5.3k tris).
- **Textures:** each clothing asset carries its own PBR textures (diffuse, optional normal),
  embedded in the GLB at 512 px JPEG. The scarf uses the existing `cloth_wool` Poly Haven
  set at runtime.
- **No more procedural garment shells** — no lofted coat, skirt, cap or gloves. The clothes
  are real MakeHuman assets with proper topology and UVs.

### Result at runtime

| Metric | Before (shells) | After (CC0 clothes) |
|---|---|---|
| Triangles | ~15,800 | **16,769** |
| Materials | 8 | **7** (`boots`, `hood`, `pants`, `tunic`, `cloth_scarf`, `skin`, `eye`) |
| Runtime GLB size | 437 kB | **726 kB** (meshopt-compressed; 5 embedded 512 px textures) |
| Budget | 20k | ✅ **under budget** |

**Front:** viking tunic shows clearly (patterned weave, belt, sleeves); hood covers head and
neck; scarf wraps lower face (only eyes visible). **Side:** boots visible below tunic hem,
hood drapes onto shoulders. **Back:** tunic hangs below belt, hood covers nape of neck.
**Walking animation:** clothes deform naturally with the body (skin weights from MPFB), no
interpenetration visible.

**`asset-src/characters/makehuman/`** vendored (CC0): each clothing folder has `.mhclo`,
`.obj`, `.mhmat` and 512 px JPEG textures. Full credits in
`public/assets/characters/CREDITS.md`.

### Retarget

Unchanged: per-bone world-rotation delta from rest, with rest-direction alignment (A-pose →
T-pose). Speed scaling uses the MPFB rig's leg length (0.929 m). 5 clips: `Idle_Loop`,
`Walk_Loop`, `Jog_Fwd_Loop`, `Sprint_Loop`, `Interact`.

## Known limits (honest)

- Skin and eyes are plain materials (no textures) until the appearance decision (O-04).
- The monk hood (Donitz) is designed for a robe/mantle; worn with the tunic it sits higher
  than a typical traveller's hood. Still covers the face as desired (O-04).
- The viking tunic colours are blue-grey rather than the warmer Morhal palette; the runtime
  tint in `character.ts` adjusts it slightly (×0.78/0.74/0.68).
- Strikes and dodges have no clips of their own yet; the dodge is a sprint dash.
