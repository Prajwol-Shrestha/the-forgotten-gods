"""
Trim the Quaternius Universal Animation Library GLB to the traveller stand-in:
the neutral 'Mannequin' mesh, its armature, and only the clips the game uses.

Run headless (Blender 4.2+):
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
    --python tools/trim_character.py -- <UAL1_Standard.glb> asset-src/characters/ual_mannequin.glb

The result is the animation source for tools/build_traveller.py (D-54 B4), which makes the shipped traveller.
"""
import sys
import bpy

KEEP_CLIPS = {"Idle_Loop", "Walk_Loop", "Jog_Fwd_Loop", "Sprint_Loop", "Interact"}

src, out = sys.argv[sys.argv.index("--") + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

for obj in list(bpy.data.objects):
    if obj.type == "MESH" and obj.name != "Mannequin":
        bpy.data.objects.remove(obj, do_unlink=True)

missing = KEEP_CLIPS - {a.name for a in bpy.data.actions}
if missing:
    sys.exit(f"missing clips: {sorted(missing)}")
for action in list(bpy.data.actions):
    if action.name not in KEEP_CLIPS:
        bpy.data.actions.remove(action)

# Make every kept action exportable (the importer leaves them as NLA/stashed).
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
arm.animation_data_create()
for track in list(arm.animation_data.nla_tracks):
    arm.animation_data.nla_tracks.remove(track)
for action in bpy.data.actions:
    action.use_fake_user = True
    track = arm.animation_data.nla_tracks.new()
    track.name = action.name
    track.strips.new(action.name, int(action.frame_range[0]), action)
arm.animation_data.action = None

bpy.ops.export_scene.gltf(
    filepath=out,
    export_format="GLB",
    export_animations=True,
    export_animation_mode="NLA_TRACKS",
    export_force_sampling=True,
    export_yup=True,
)
mesh = bpy.data.objects["Mannequin"]
dims = mesh.dimensions
print(f"TRIM_OK clips={sorted(a.name for a in bpy.data.actions)} height={max(dims):.3f}")
