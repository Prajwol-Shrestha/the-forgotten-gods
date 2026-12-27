"""
Builds the Stage 2/3 greybox test course in Blender and exports it.

  Blender -b --factory-startup --python tools/build_test_course.py -- <out_dir> [--broken <file.glb>]

Writes <out_dir>/test_course.glb (normally asset-src/exports/, then `npm run assets`
optimises it into public/) and asset-src/levels/test_course.blend.
With --broken, instead writes a small deliberately broken level for the
validator test. Coordinates below are in three.js space (Y up, -Z forward)
and converted to Blender's Z-up on creation.
"""
import math
import os
import sys

import bpy

args = sys.argv[sys.argv.index("--") + 1:]
out_dir = args[0]
broken_path = args[args.index("--broken") + 1] if "--broken" in args else None

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from greybox import *  # noqa: E402,F403  (scene setup + helpers)


def build_course():
    box("ground", "ground", 120, 1, 120, 0, -0.5, 0)

    def stairs(name, x, rise, count, m):
        depth = 0.32
        for i in range(count):
            h = rise * (i + 1)
            box(f"{name}_{i}", m, 2, h, depth, x, h / 2, -2 - depth * (i + 0.5))
        top = rise * count
        box(f"{name}_top", m, 2, top, 2, x, top / 2, -2 - depth * count - 1)

    stairs("stairs_15cm", -12, 0.15, 8, "ok")
    stairs("stairs_25cm", -8, 0.25, 5, "warn")
    stairs("stairs_40cm", -4, 0.4, 3, "block")

    def ramp(name, x, deg, m):
        a = math.radians(deg)
        L, th = 6, 0.3
        box(name, m, 2.5, th, L, x, (L / 2) * math.sin(a) - (th / 2) * math.cos(a), -2 - ((th / 2) * math.sin(a) + (L / 2) * math.cos(a)), rx=a)

    ramp("ramp_20", 4, 20, "ok")
    ramp("ramp_30", 8, 30, "warn")
    ramp("ramp_40", 12, 40, "block")

    box("ledge", "stone", 4, 1.5, 4, 0, 0.75, -12)
    for i in range(6):
        box(f"ledge_step_{i}", "stone", 1.6, 0.25 * (i + 1), 0.32, 0, 0.125 * (i + 1), -10 + 0.32 * (6 - i) - 0.16)

    wz = -16
    box("wall_left", "wall", 5.55, 3, 0.3, -8 - 0.45 - 2.775, 1.5, wz)
    box("wall_right", "wall", 5.55, 3, 0.3, -8 + 0.45 + 2.775, 1.5, wz)
    box("wall_lintel", "wall", 0.9, 0.9, 0.3, -8, 2.55, wz)

    cl = 8
    cz = wz - 0.15 - cl / 2
    box("corridor_w", "wall", 0.3, 2.6, cl, -8 - 0.65, 1.3, cz)
    box("corridor_e", "wall", 0.3, 2.6, cl, -8 + 0.65, 1.3, cz)
    box("corridor_roof", "wall", 1.6, 0.2, cl / 2, -8, 2.5, cz - cl / 4)

    rz = wz - 0.15 - cl - 2.15
    box("room_n", "wall", 4.6, 2.4, 0.3, -8, 1.2, rz - 2.15)
    box("room_w", "wall", 0.3, 2.4, 4, -10.15, 1.2, rz)
    box("room_e", "wall", 0.3, 2.4, 4, -5.85, 1.2, rz)
    box("room_s_w", "wall", 1.55, 2.4, 0.3, -9.375, 1.2, rz + 2.15)
    box("room_s_e", "wall", 1.55, 2.4, 0.3, -6.625, 1.2, rz + 2.15)
    box("room_ceiling", "wall", 4.6, 0.2, 4.6, -8, 2.3, rz)
    box("table", "wood", 1.2, 0.75, 0.8, -8.3, 0.375, rz - 0.4)
    box("chair_a", "wood", 0.45, 0.45, 0.45, -9.2, 0.225, rz - 0.4)
    box("chair_b", "wood", 0.45, 0.45, 0.45, -7.4, 0.225, rz + 0.3)
    box("shelf", "wood", 1.8, 1.8, 0.4, -8, 0.9, rz - 1.8)
    box("crate_room", "wood", 0.9, 0.9, 0.9, -9.4, 0.45, rz + 1.2)
    cylinder("barrel_room", "wood", 0.35, 0.9, -6.6, 0.45, rz - 1.2)

    for i, (x, z, s, h) in enumerate([(2, -18, 0.9, 0.9), (3.2, -19.5, 0.6, 0.6), (5, -17.5, 1.2, 0.7), (6.5, -20, 0.9, 1.4), (4, -22, 0.5, 0.5), (7.5, -23, 1, 1)]):
        box(f"crate_{i}", "wood", s, h, s, x, h / 2, z)
    cylinder("barrel_a", "wood", 0.35, 0.9, 2.8, 0.45, -21)
    cylinder("barrel_b", "wood", 0.35, 0.9, 5.8, 0.45, -21.6)
    cylinder("log", "wood", 0.25, 3, 3.5, 0.25, -24.5, lying=True)

    # Uneven terrain: 14 x 14 m, 28 x 28 cells, heights fade to 0 at the edges.
    me = bpy.data.meshes.new("terrain")
    bm = bmesh.new()
    n, size = 28, 14.0
    verts = {}
    for i in range(n + 1):
        for j in range(n + 1):
            x = -size / 2 + size * i / n
            z = -size / 2 + size * j / n
            fade = max(0.0, 1 - max(abs(x), abs(z)) / 7)
            h = (math.sin(x * 0.9) * math.cos(z * 0.7) * 0.5 + math.sin(x * 2.3 + z * 1.7) * 0.12 + 0.3) * fade
            verts[i, j] = bm.verts.new((x, -z, max(0.0, h)))
    for i in range(n):
        for j in range(n):
            bm.faces.new((verts[i, j], verts[i, j + 1], verts[i + 1, j + 1], verts[i + 1, j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    solid("terrain", me, "ground", 17, 0.005, -20)

    for z in range(20, -41, -5):
        box(f"pillar_w_{-z if z < 0 else z}{'n' if z < 0 else ''}", "pillar", 0.6, 6, 0.6, -25, 3, z)
        box(f"pillar_e_{-z if z < 0 else z}{'n' if z < 0 else ''}", "pillar", 0.6, 6, 0.6, 25, 3, z)

    # Hooks.
    empty("SPAWN_default", 0, 0.05, 10, facing=0.0)
    for name, x, z in [("stairs", -8, 0), ("ramps", 8, 0), ("ledge", 0, -8), ("corridor", -8, -13), ("room", -8, -24), ("clutter", 4, -15), ("terrain", 17, -12)]:
        empty(f"SPAWN_{name}", x, 0.5, z, facing=0.0)
    volume("CAM_room", 4, 2.2, 4, -8, 1.1, rz, profile="interior")
    volume("CAM_corridor_roofed", 1, 2.4, cl / 2, -8, 1.2, cz - cl / 4, profile="interior")


def build_broken():
    """Small level with known mistakes; the validator test checks each one."""
    box("ground", "ground", 10, 1, 10, 0, -0.5, 0)
    bpy.data.objects["COL_ground"].pop("surface")  # COL_ without surface
    empty("SPAWN_gate", 0, 0.05, 3)  # no SPAWN_default
    empty("INTR_portrait", 1, 1, 0)  # near-miss prefix
    empty("INT_Portrait", 1, 1, 1)  # bad id grammar
    empty("TRIG_door", 2, 1, 0, spawn="gat")  # empty without size + missing spawn
    volume("CAM_hall", 2, 2, 2, 0, 1, 0)  # volume without profile
    a = empty("INT_bowl", 0, 1, 2)
    b = empty("INT_bowl", 0, 1, 2.5)  # Blender renames to INT_bowl.001
    assert b.name == "INT_bowl.001", b.name


if broken_path:
    build_broken()
    export(broken_path)
    print(f"BUILD_OK broken -> {broken_path}")
else:
    build_course()
    os.makedirs("asset-src/levels", exist_ok=True)
    smooth_shading()  # before saving: the lightmap bake re-exports from the .blend
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath("asset-src/levels/test_course.blend"), compress=True)
    out = os.path.join(out_dir, "test_course.glb")
    export(out)
    print(f"BUILD_OK objects={len(col.objects)} -> {out}")
