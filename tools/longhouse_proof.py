"""
B2 repeatability proof (D-54 §8/§9): the same longhouse kit, three different houses.

Builds three variants from parameters only (no hand edits) that differ in footprint, roof
pitch, door side, hinge, windows, wear, hearth/chimney/drift and furniture. For each it
exports a GLB, renders a three-quarter view and prints triangles, materials and the
runtime texture memory the house needs.

  Blender -b --python tools/longhouse_proof.py -- <out_dir>

Writes <out_dir>/proof_<variant>.glb and <out_dir>/proof_<variant>.png, and prints a
JSON report (also written to <out_dir>/proof-report.json).
"""
import json
import math
import os
import re
import sys
import time

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import greybox as gb  # noqa: E402
from longhouse import build_longhouse  # noqa: E402

# Kit palette/surface entries shared with tools/build_village.py (the kit uses these names).
gb.PALETTE.update(snow=0xD3D8DC, ice=0xA9C3CF, timber=0x6B5440, roof=0x4F4A45,
                  carving=0x2A2622, dark=0x15181B, logwall=0x6E5844, rock=0x8A867E)
gb.SURFACE.update(carving="stone", snow="snow", ice="ice", timber="wood", roof="wood",
                  dark="stone", logwall="wood", rock="stone")

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "/tmp/longhouse_proof"
os.makedirs(OUT, exist_ok=True)

# The engine's runtime material -> Poly Haven texture-set map (src/game/surfaces.ts),
# read here so the memory figures stay tied to the actual runtime configuration.
ROOT = os.path.abspath(os.path.join(HERE, ".."))
with open(os.path.join(ROOT, "src", "game", "surfaces.ts"), encoding="utf-8") as f:
    SURFACES_TS = f.read()
MATERIAL_SET = dict(re.findall(r"^\s*(\w+):\s*\{\s*set:\s*'(\w+)'", SURFACES_TS, re.M))
# Every runtime set is three 1024 px maps (colour, normal, roughness), RGBA8 with mipmaps.
TEX_BYTES_PER_PIXEL = 4
TEX_MIPS = 4 / 3
SET_RGB = {
    "snow_02": (0xE8EDF2),
    "rock_face": (0x9A958C),
    "weathered_planks": (0x8A6A4A),
    "pine_bark": (0x6E5844),
    "roof_slates_02": (0x4F4A45),
}


def set_bytes(size=1024):
    return int(size * size * TEX_BYTES_PER_PIXEL * TEX_MIPS * 3)  # colour + normal + roughness


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    col = bpy.data.collections.new("zone")
    scene.collection.children.link(col)
    gb.scene = scene
    gb.col = col
    gb.MATS.clear()
    return scene


srgb_to_linear = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4  # noqa: E731


VARIANTS = [
    dict(
        name="croft", hid="proof_croft", x=0.0, z=0.0, w=7.0, d=6.0, th=math.radians(15.0),
        seed=101, pitch_deg=40.0, door_side="east", door_hinge="left", wear=0.22,
        windows=[dict(side="south", u=1.5, w=1.0, h=1.0)],
        hearth_side="west", drift="north",
        table=dict(w=1.3, d=0.8, top=0.93, cx=-0.2, cz=0.1, bench=True), benches=2,
    ),
    dict(
        name="house", hid="proof_house", x=0.0, z=0.0, w=11.0, d=8.0, th=math.radians(-10.0),
        seed=202, pitch_deg=47.0, door_side="south", door_hinge="right", wear=0.55,
        windows=[dict(side="south", u=-3.1, w=1.1, h=1.08, sill=1.32),
                 dict(side="south", u=3.1, w=1.1, h=1.08, sill=1.32)],
        hearth_side="north", hearth_u=-2.6, chimney=True, drift="east",
        table=dict(w=2.7, d=0.9, top=0.96, cx=0.0, cz=0.1, bench=True), benches=2,
    ),
    dict(
        name="hall", hid="proof_hall", x=0.0, z=0.0, w=16.0, d=9.0, th=math.radians(20.0),
        seed=303, pitch_deg=42.0, door_side="west", door_u=1.5, door_w=1.55, door_h=2.4,
        door_hinge="left", wear=0.88,
        windows=[dict(side="south", u=-4.8, w=1.15, h=1.12, sill=1.32),
                 dict(side="south", u=-0.5, w=1.15, h=1.12, sill=1.32),
                 dict(side="south", u=3.8, w=1.15, h=1.12, sill=1.32)],
        hearth_side="north", hearth_u=-3.1, chimney=True, drift="south",
        table=dict(w=4.8, d=0.95, top=0.97, cx=0.0, cz=-0.4, bench=True), benches=2,
    ),
]

# World-space outward normal of each wall in house-local three.js coordinates.
WALL_N = {"south": (0.0, 1.0), "north": (0.0, -1.0), "east": (1.0, 0.0), "west": (-1.0, 0.0)}


def tri_count(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def build_variant(v):
    scene = reset_scene()
    t0 = time.time()
    build_longhouse(
        v["hid"], v["x"], v["z"], v["w"], v["d"], v["th"],
        **{k: v[k] for k in v if k not in ("name", "hid", "x", "z", "w", "d", "th")},
    )
    build_s = time.time() - t0

    visual, hooks, collision = [], [], []
    tri_by_mat = {}
    for ob in gb.col.objects:
        if ob.type != "MESH":
            continue
        n = tri_count(ob)
        if ob.name.startswith("COL_"):
            collision.append(n)
        elif ob.name.startswith(("CAM_", "TRIG_")):
            hooks.append(n)
        else:
            visual.append(n)
            for m in ob.data.materials:
                if m and m.name not in tri_by_mat:
                    tri_by_mat[m.name] = 0
            # Each kit object is merged per material, so name suffix == material.
            mat = ob.name[len(v["hid"]) + 1:]
            tri_by_mat[mat] = tri_by_mat.get(mat, 0) + n

    materials = sorted(tri_by_mat)
    sets = sorted({MATERIAL_SET[m] for m in materials if m in MATERIAL_SET})
    report = dict(
        name=v["name"],
        params=dict(
            w=v["w"], d=v["d"], th_deg=round(math.degrees(v["th"]), 1), pitch_deg=v["pitch_deg"],
            door_side=v["door_side"], door_hinge=v["door_hinge"], wear=v["wear"],
            windows=len(v.get("windows", [])), chimney=bool(v.get("chimney", False)),
            drift=v.get("drift"), table=bool(v.get("table")), seed=v["seed"],
        ),
        triangles=dict(
            visual=sum(visual),
            collision=sum(collision),
            hook_volumes=sum(hooks),
            by_material=dict(sorted(tri_by_mat.items())),
        ),
        objects=dict(visual=len(visual), collision=len(collision)),
        materials=materials,
        texture_sets=sets,
        texture_bytes_per_house=len(sets) * set_bytes(),
        texture_mb_per_house=round(len(sets) * set_bytes() / (1024 * 1024), 1),
        build_seconds=round(build_s, 3),
    )

    # Export the variant (same path build_village uses).
    gb.export(os.path.join(OUT, f"proof_{v['name']}.glb"))

    # Workbench render: set viewport colours from the palette so materials read clearly.
    for m in bpy.data.materials:
        rgb = gb.PALETTE.get(m.name)
        if rgb is not None:
            m.diffuse_color = (
                srgb_to_linear(((rgb >> 16) & 255) / 255),
                srgb_to_linear(((rgb >> 8) & 255) / 255),
                srgb_to_linear((rgb & 255) / 255),
                1.0,
            )
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.shading.show_shadows = True
    scene.display.shading.shadow_intensity = 0.45
    scene.display.shading.show_cavity = True
    scene.display.shading.cavity_type = "BOTH"
    scene.display.shading.show_object_outline = False
    scene.render.resolution_x = 960
    scene.render.resolution_y = 640
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "PNG"
    world = bpy.data.worlds.new("ProofWorld")
    scene.world = world
    world.color = (0.72, 0.76, 0.82)

    # Three-quarter view from the door side.
    nx0, nz0 = WALL_N[v["door_side"]]
    c, s = math.cos(v["th"]), math.sin(v["th"])
    nx, nz = nx0 * c + nz0 * s, -nx0 * s + nz0 * c  # rotate the wall normal with the house
    a = math.radians(34.0)  # swing to a three-quarter angle
    vx, vz = nx * math.cos(a) + nz * math.sin(a), -nx * math.sin(a) + nz * math.cos(a)
    dist = max(v["w"], v["d"]) * 1.35 + 6.0
    elev = math.radians(24.0)
    target_three = (v["x"], 2.7, v["z"])
    cam_three = (
        target_three[0] + vx * dist * math.cos(elev),
        target_three[1] + dist * math.sin(elev),
        target_three[2] + vz * dist * math.cos(elev),
    )
    cam_b = Vector((cam_three[0], -cam_three[2], cam_three[1]))
    target_b = Vector((target_three[0], -target_three[2], target_three[1]))
    cam_data = bpy.data.cameras.new("ProofCam")
    cam_data.lens = 48
    cam = bpy.data.objects.new("ProofCam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = cam_b
    cam.rotation_euler = (target_b - cam_b).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    scene.render.filepath = os.path.join(OUT, f"proof_{v['name']}.png")
    bpy.ops.render.render(write_still=True)
    return report


reports = [build_variant(v) for v in VARIANTS]

# Projection to 10 houses, both as a naive per-house sum and with the runtime's shared
# texture cache (surfaces.ts caches each Poly Haven set once for the whole game).
total_tris = sum(r["triangles"]["visual"] for r in reports)
total_col = sum(r["triangles"]["collision"] for r in reports)
all_sets = sorted({s for r in reports for s in r["texture_sets"]})
avg_tris = total_tris / len(reports)
avg_sets = sum(len(r["texture_sets"]) for r in reports) / len(reports)
summary = dict(
    variants=reports,
    projection_10=dict(
        geometry_triangles_naive=round(avg_tris * 10),
        collision_triangles_naive=round((total_col / len(reports)) * 10),
        texture_mb_naive=round(avg_sets * 10 * set_bytes() / (1024 * 1024), 1),
        unique_texture_sets=all_sets,
        texture_mb_shared_cache=round(len(all_sets) * set_bytes() / (1024 * 1024), 1),
        texture_set_mb_each=round(set_bytes() / (1024 * 1024), 1),
        note="Uncompressed RGBA8 with mipmaps, 3 x 1024 px maps per set; KTX2 not yet implemented.",
    ),
)
with open(os.path.join(OUT, "proof-report.json"), "w", encoding="utf-8") as f:
    json.dump(summary, f, indent=2)

print("PROOF_JSON " + json.dumps(summary))
for r in reports:
    print(
        f"PROOF {r['name']}: {r['triangles']['visual']} visual tris, {r['triangles']['collision']} collision tris, "
        f"{len(r['materials'])} materials, {len(r['texture_sets'])} texture sets ({r['texture_mb_per_house']} MiB) "
        f"in {r['build_seconds']} s"
    )
p = summary["projection_10"]
print(
    f"PROOF 10 houses: ~{p['geometry_triangles_naive']} visual tris, ~{p['collision_triangles_naive']} collision tris, "
    f"textures naive {p['texture_mb_naive']} MiB, shared cache {p['texture_mb_shared_cache']} MiB "
    f"({len(p['unique_texture_sets'])} sets x {p['texture_set_mb_each']} MiB)"
)
