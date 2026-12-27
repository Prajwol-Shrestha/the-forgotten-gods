# Benchmark B4 (traveller): draft built

The mannequin stand-in is replaced by a draft traveller made with the planned pipeline
(VISUAL_FIDELITY_REVIEW §6: MPFB2 base, CC0). **Appearance is not decided (D-05):** the body uses
neutral MakeHuman settings and the face is covered by a hood and scarf, which suits Morhal's winter and
leaves the choice to you.

## How it is made

`tools/build_traveller.py` (Blender, headless, about 10 s):

1. **Body:** MPFB2 human, `game_engine` rig (53 bones, Unreal-style names).
2. **Animation:** the five Quaternius UAL clips retargeted per bone. Each target bone takes the source
   bone's world-space rotation change from its rest pose, after a rest-direction alignment (MPFB rests
   in an A-pose, UAL in a T-pose). Pelvis travel is scaled by leg length; clip speeds in
   `character.ts` are scaled to match (0.929).
3. **Garments** are generated from the body: a wool coat (volume-preserving smoothing, front clamped
   straight), a lofted coat skirt and belt, a hood and mantle, a scarf, linen trousers, leather boots
   and gloves. Shells inherit the body's skin weights; body faces fully under a garment are deleted, so
   nothing pokes through and the triangle count drops.
4. **Materials** by name, textured at runtime from CC0 Poly Haven fabrics (`cloth_wool`,
   `cloth_linen`, `leather`, 512 px).

**Result:** about 15.8k triangles (budget 20k), 8 materials, 437 kB compressed.

**Captures:** `b4/retarget-bare.jpg` (retarget check on the bare body),
`b4/traveller-draft-poses.jpg` (idle/walk/run, front and side), `b4/traveller-draft-back.jpg`,
`b4/traveller-draft-backlit.jpg`.

## Known limits (honest)

- Garments are body-derived shells, so the silhouette is fitted rather than loose. A real cloak needs
  hand-modelled or CC0 MakeHuman clothing assets (with their per-asset licences checked) and ideally
  cloth simulation baked into the clips.
- Skin and eyes are plain materials (no textures) until the appearance decision.
- The coat skirt is weighted pelvis to thighs. At a full sprint the thighs push the front.
- Only locomotion clips are retargeted (idle, walk, jog, sprint, plus `Interact`, kept for later use). Strikes and dodges have no clips of their own yet; the dodge is a sprint dash. Dedicated clips come with the combat pass.
