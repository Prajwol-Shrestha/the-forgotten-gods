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

import bmesh
import bpy
from mathutils import Matrix

args = sys.argv[sys.argv.index("--") + 1:]
out_dir = args[0]
broken_path = args[args.index("--broken") + 1] if "--broken" in args else None

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = bpy.data.collections.new("zone")
scene.collection.children.link(col)

# three (x, y, z) -> Blender (x, -z, y); a proper rotation, det +1.
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
MATS = {}


def srgb_to_linear(c):
    """Palette values are sRGB hex (as in CSS); Blender and glTF store linear."""
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def mat(name, rgb):
    if name not in MATS:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = (*[srgb_to_linear(((rgb >> s) & 255) / 255) for s in (16, 8, 0)], 1)
        bsdf.inputs["Roughness"].default_value = 0.9
        MATS[name] = m
    return MATS[name]


PALETTE = dict(ground=0x6F7A5E, stone=0x9A958C, wood=0x8A6A4A, ok=0x7FA36B, warn=0xC9A64B, block=0xB0574A, wall=0xB8B0A2, pillar=0x575C66)
SURFACE = dict(ground="snow", stone="stone", wood="wood", ok="stone", warn="stone", block="stone", wall="stone", pillar="stone")


def place(obj, x, y, z, rx=0.0, rz=0.0):
    """Sets obj's transform from a three.js position and X/Z rotations."""
    m3 = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, "Z") @ Matrix.Rotation(rx, 4, "X")
    obj.matrix_world = C @ m3 @ C.inverted()


def solid(name, mesh, m, x, y, z, rx=0.0, rz=0.0):
    """Visual mesh plus a COL_ proxy sharing the same mesh data (exported once)."""
    mesh.materials.append(mat(m, PALETTE[m]))
    vis = bpy.data.objects.new(name, mesh)
    colobj = bpy.data.objects.new(f"COL_{name}", mesh)
    colobj["surface"] = SURFACE[m]
    for o in (vis, colobj):
        col.objects.link(o)
        place(o, x, y, z, rx, rz)
    return vis


def box_mesh(w, h, d):
    """Box with three.js dims (width X, height Y, depth Z) in its local three space."""
    me = bpy.data.meshes.new("box")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)  # Blender local axes: x=w, y=d, z=h
    bm.to_mesh(me)
    bm.free()
    return me


def box(name, m, w, h, d, x, y, z, rx=0.0):
    return solid(name, box_mesh(w, h, d), m, x, y, z, rx)


def cylinder(name, m, r, h, x, y, z, lying=False):
    me = bpy.data.meshes.new("cyl")
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=r, radius2=r, depth=h)
    bm.to_mesh(me)
    bm.free()
    return solid(name, me, m, x, y, z, rz=math.pi / 2 if lying else 0.0)


def volume(name, w, h, d, x, y, z, **props):
    """An unrendered box volume (CAM_/TRIG_): mesh without material."""
    o = bpy.data.objects.new(name, box_mesh(w, h, d))
    for k, v in props.items():
        o[k] = v
    col.objects.link(o)
    place(o, x, y, z)
    return o


def empty(name, x, y, z, **props):
    o = bpy.data.objects.new(name, None)
    for k, v in props.items():
        o[k] = v
    col.objects.link(o)
    place(o, x, y, z)
    return o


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


def export(path):
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_extras=True,
        export_yup=True,
        export_apply=False,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
    )


if broken_path:
    build_broken()
    export(broken_path)
    print(f"BUILD_OK broken -> {broken_path}")
else:
    build_course()
    os.makedirs("asset-src/levels", exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath("asset-src/levels/test_course.blend"), compress=True)
    out = os.path.join(out_dir, "test_course.glb")
    export(out)
    print(f"BUILD_OK objects={len(col.objects)} -> {out}")
