"""
Lightmap bake test (roadmap Stage 4: "bake one building's lightmap end-to-end").

  Blender -b asset-src/levels/village.blend --python tools/bake_lightmap.py -- <exports_dir>

Bakes the widow's house: a second UV map ("lightmap") packed into one atlas across
all its parts (the longhouse kit emits merged `widow_<material>` meshes), Cycles
diffuse bake (direct + indirect, no albedo) from a dim dusk sky plus a warm hearth
light at the `LIGHT_widow` anchor, saved as <exports_dir>/lightmaps/widow.png. Tags the
parts with LIGHTMAP = "widow" and re-exports <exports_dir>/village.glb (the second
UV map exports as TEXCOORD_1). The runtime applies the texture as material.lightMap
on UV channel 1 (zoneLoader.ts). Sun and sky stay live at runtime.
"""
import os
import sys

import bpy

out_dir = sys.argv[sys.argv.index("--") + 1:][0]
# Note: don't import greybox here; importing it resets the scene.

NAME = "widow"
SIZE = 512
scene = bpy.context.scene
parts = [o for o in scene.objects
         if o.type == "MESH" and o.name.startswith(f"{NAME}_") and not o.name.startswith(("COL_", "CAM_"))]
assert parts, "no widow_ meshes found; build the village first"

# 1. Second UV map, packed into one atlas across all parts.
bpy.ops.object.select_all(action="DESELECT")
for o in parts:
    if len(o.data.uv_layers) == 0:
        o.data.uv_layers.new(name="base")  # keep the lightmap on TEXCOORD_1 even for untextured greybox
    if "lightmap" not in o.data.uv_layers:
        o.data.uv_layers.new(name="lightmap")
    o.data.uv_layers.active = o.data.uv_layers["lightmap"]
    o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.lightmap_pack(PREF_CONTEXT="ALL_FACES", PREF_PACK_IN_ONE=True, PREF_NEW_UVLAYER=False,
                         PREF_BOX_DIV=12, PREF_MARGIN_DIV=0.3)
bpy.ops.object.mode_set(mode="OBJECT")

# 2. Bake target: one image, set as the active node in every material the parts use.
image = bpy.data.images.new(f"LM_{NAME}", SIZE, SIZE)
added = []
for m in {s.material for o in parts for s in o.material_slots if s.material}:
    node = m.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = image
    m.node_tree.nodes.active = node
    added.append((m, node))

# 3. Bake lighting: dim dusk sky + warm hearth (point light at the hearth prop).
world = scene.world or bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.20, 0.24, 0.32, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.6
hearth = bpy.data.objects[f"LIGHT_{NAME}"]  # hearth anchor emitted by tools/longhouse.py
light = bpy.data.objects.new("bake_hearth", bpy.data.lights.new("bake_hearth", "POINT"))
light.data.energy = 120
light.data.color = (1.0, 0.62, 0.32)
light.data.shadow_soft_size = 0.3
scene.collection.objects.link(light)
light.location = hearth.matrix_world.translation.copy()
light.location.z += 0.35  # Blender Z is up; hang just above the firebox

scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 128
scene.render.bake.margin = 4
scene.render.bake.use_clear = True
bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=4, use_clear=True)

os.makedirs(os.path.join(out_dir, "lightmaps"), exist_ok=True)
png = os.path.join(out_dir, "lightmaps", f"{NAME}.png")
image.filepath_raw = os.path.abspath(png)
image.file_format = "PNG"
image.save()

# 4. Clean up bake-only setup, tag parts, re-export.
for m, node in added:
    m.node_tree.nodes.remove(node)
bpy.data.objects.remove(light)
for o in parts:
    o["LIGHTMAP"] = NAME
    o.data.uv_layers.active = o.data.uv_layers[0]  # base UVs stay first (TEXCOORD_0)
bpy.ops.wm.save_mainfile(compress=True)
bpy.ops.export_scene.gltf(filepath=os.path.join(out_dir, "village.glb"), export_format="GLB", export_extras=True,
                          export_yup=True, export_apply=False, export_animations=False, export_cameras=False, export_lights=False,
                          # keep in step with greybox.export(): one COLOR_0 (foliage occlusion, trodden paths)
                          export_vertex_color="ACTIVE", export_all_vertex_colors=False)
print(f"BAKE_OK parts={len(parts)} -> {png}")
