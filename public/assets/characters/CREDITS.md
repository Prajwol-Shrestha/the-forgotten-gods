# Character asset credits

## traveller.glb

- **Source:** "Universal Animation Library" [Standard, free tier] by Quaternius,
  https://quaternius.itch.io/universal-animation-library (file `Unreal-Godot/UAL1_Standard.glb`,
  root motion disabled). Downloaded 2026-12-26.
- **Licence:** CC0 1.0 Universal (public domain dedication),
  https://creativecommons.org/publicdomain/zero/1.0/ (as stated in the pack's `License.txt`).
  No attribution required; credited as a courtesy.
- **Changes:** trimmed with `tools/trim_character.py` (Blender 5.3, headless) to the `Mannequin`
  mesh (13.7k triangles), its 65-bone humanoid armature, and five clips: `Idle_Loop`, `Walk_Loop`,
  `Jog_Fwd_Loop`, `Sprint_Loop`, `Interact`. Colours are overridden at load time in
  `src/game/character.ts`.
- **Status:** a stand-in for the traveller during technical testing, not final art.
