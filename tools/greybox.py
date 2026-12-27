"""
Shared Blender greybox helpers for level builder scripts (tools/build_*.py).
Coordinates are three.js space (Y up, -Z forward), converted to Blender's Z-up on creation.
Import after putting tools/ on sys.path; importing resets the Blender scene.
"""
import math

import bmesh
import bpy
from mathutils import Matrix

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


# Material name -> sRGB colour and walking surface. Levels may add entries.
PALETTE = dict(ground=0x6F7A5E, stone=0x9A958C, wood=0x8A6A4A, ok=0x7FA36B, warn=0xC9A64B, block=0xB0574A, wall=0xB8B0A2, pillar=0x575C66)
SURFACE = dict(ground="snow", stone="stone", wood="wood", ok="stone", warn="stone", block="stone", wall="stone", pillar="stone")


def place(obj, x, y, z, rx=0.0, rz=0.0, ry=0.0):
    """Sets obj's transform from a three.js position and rotations (yaw ry, then roll rz, then pitch rx)."""
    m3 = Matrix.Translation((x, y, z)) @ Matrix.Rotation(ry, 4, "Y") @ Matrix.Rotation(rz, 4, "Z") @ Matrix.Rotation(rx, 4, "X")
    obj.matrix_world = C @ m3 @ C.inverted()


def solid(name, mesh, m, x, y, z, rx=0.0, rz=0.0, ry=0.0, collide=True):
    """Visual mesh plus (if collide) a COL_ proxy sharing the same mesh data (exported once)."""
    mesh.materials.append(mat(m, PALETTE[m]))
    vis = bpy.data.objects.new(name, mesh)
    objs = [vis]
    if collide:
        colobj = bpy.data.objects.new(f"COL_{name}", mesh)
        colobj["surface"] = SURFACE[m]
        objs.append(colobj)
    for o in objs:
        col.objects.link(o)
        place(o, x, y, z, rx, rz, ry)
    return vis


def collider(name, mesh, surface, x, y, z, ry=0.0):
    """Invisible COL_ only (boundaries)."""
    o = bpy.data.objects.new(f"COL_{name}", mesh)
    o["surface"] = surface
    col.objects.link(o)
    place(o, x, y, z, ry=ry)
    return o


def box_mesh(w, h, d):
    """Box with three.js dims (width X, height Y, depth Z) in its local three space."""
    me = bpy.data.meshes.new("box")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)  # Blender local axes: x=w, y=d, z=h
    bm.to_mesh(me)
    bm.free()
    return me


def box(name, m, w, h, d, x, y, z, rx=0.0, ry=0.0, collide=True):
    return solid(name, box_mesh(w, h, d), m, x, y, z, rx, ry=ry, collide=collide)


def cone_mesh(r1, r2, h, segments=16):
    me = bpy.data.meshes.new("cone")
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=r1, radius2=r2, depth=h)
    bm.to_mesh(me)
    bm.free()
    return me


def cylinder(name, m, r, h, x, y, z, lying=False, segments=16, collide=True):
    return solid(name, cone_mesh(r, r, h, segments), m, x, y, z, rz=math.pi / 2 if lying else 0.0, collide=collide)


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




SHARP_ANGLE = math.radians(50)


def smooth_shading():
    """Asset standard (D-54 B3): smooth normals, edges sharper than 50 degrees stay hard.
    Removes the faceted low-poly look from terrain, logs, rocks and crowns; box corners stay crisp."""
    for me in bpy.data.meshes:
        if not me.polygons or me.has_custom_normals:  # authored normals (foliage cards) stay
            continue
        me.shade_smooth()
        me.set_sharp_from_angle(angle=SHARP_ANGLE)


def export(path):
    smooth_shading()
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_extras=True,
        export_yup=True,
        export_apply=False,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_vertex_color="ACTIVE",  # foliage occlusion, trodden paths (COLOR_0)
        export_all_vertex_colors=False,  # else a blank COLOR_0 is written and ours lands in COLOR_1
    )
