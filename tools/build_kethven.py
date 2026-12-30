"""
Zone C: Kethven, the stone-cutters' hamlet north of Morhal (Mission 2; docs/MISSION2_DESIGN.md).

  Blender -b --factory-startup --python tools/build_kethven.py -- <out_dir>

Writes <out_dir>/kethven.glb and asset-src/levels/kethven.blend. Coordinates are
three.js space: x east, y up, z south (north = -z). The hamlet sits on the north road
out of Morhal: seven buildings around a way-shrine, a gatehouse, and the old bridge
over Keth's frozen stream at the north edge.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix

out_dir = sys.argv[sys.argv.index("--") + 1:][0]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from greybox import *  # noqa: E402,F403
from longhouse import build_longhouse  # noqa: E402

PALETTE.update(snow=0xD3D8DC, ice=0xA9C3CF, water=0x1E2A33, timber=0x6B5440, roof=0x4F4A45,
               marker=0x8E8A82, parchment=0xD8CCB0, carving=0x2A2622, bark=0x4A3B2E, pine=0x2F4A3A, road=0x8C8373, dark=0x15181B,
               logwall=0x6E5844, rock=0x8A867E,
               terrain=0xD3D8DD)  # must differ from snow: asset dedup merges identical materials, and only terrain has vertex colours
SURFACE.update(carving="stone", parchment="wood", snow="snow", ice="ice", water="ice", timber="wood", roof="wood",
               marker="stone", bark="wood", pine="wood", road="stone", dark="stone",
               logwall="wood", rock="stone", terrain="snow")

# --- terrain -----------------------------------------------------------------
BOUNDARY_R = 54.0
SHRINE = (8.0, -11.0)
BRIDGE_Z = -35.0
ICE_Y = -0.32


def stream_z(x):
    return BRIDGE_Z + 1.4 * math.sin(x * 0.11)


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def height(x, z):
    r = math.hypot(x, z)
    h = (0.6 * math.sin(x * 0.11) * math.cos(z * 0.09) + 0.4 * math.sin(x * 0.05 + z * 0.07)) * smooth((r - 44) / 10)
    # Forest-floor undulation, kept off the hamlet (floors and spawns sit at y = 0).
    h += (0.35 * math.sin(x * 0.53 + 1.3) * math.cos(z * 0.47) + 0.2 * math.sin(x * 1.1 - z * 0.9)) * smooth((r - 38) / 6)
    # Keth's stream: a shallow trough under the ice ribbon and the bridge.
    h -= 0.5 * smooth((3.2 - abs(z - stream_z(x))) / 1.8)
    return h


def trodden(x, z):
    """0 = fresh snow, 1 = packed path: the north road, shrine yard and door paths."""
    road = near_segment(x, z, 0, 46, 0, -46)
    m = smooth((2.9 - road) / 2.1)
    wheel = 0.2 * smooth((0.45 - abs(road - 0.8)) / 0.35)
    paths = [
        (0, 10, -9.5, 10, 1.3), (0, 6, 9.5, 6, 1.3), (0, -14, -9.5, -14, 1.3),
        (0, -24, 7.5, -24, 1.3), (0, 19, 14, 19, 1.1), (0, 22, -17, 22, 1.1),
        (0, -8, 16, -8, 1.1), (0, -11, 6, -11, 1.6),
    ]
    for ax, az, bx, bz, w in paths:
        d = near_segment(x, z, ax, az, bx, bz)
        m = max(m, 0.72 * smooth((w - d) / 1.1))
    sh = math.hypot(x - SHRINE[0], z - SHRINE[1])
    m = max(m, 0.55 * smooth((5.6 - sh) / 3.0))
    breakup = 0.82 + 0.18 * math.sin(x * 0.23 + 0.4) * math.cos(z * 0.19 - 0.8)
    return min(1.0, (m + wheel * m) * breakup)


def terrain(step=1.25, half=72.5):
    n = int(2 * half / step) + 1
    coords = [-half + i * step for i in range(n)]
    verts = [(x, -z, height(x, z)) for z in coords for x in coords]  # Blender axes: (x, -z, y)
    faces = [(j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1)
             for j in range(n - 1) for i in range(n - 1)]
    me = bpy.data.meshes.new("terrain")
    me.from_pydata(verts, [], faces)
    ca = me.color_attributes.new("Col", "BYTE_COLOR", "POINT")
    for i, (bx, by, _) in enumerate(verts):
        m = trodden(bx, -by)
        ca.data[i].color = tuple(1 + (c - 1) * m for c in TRODDEN) + (1.0,)
    me.color_attributes.active_color = ca
    solid("terrain", me, "terrain", 0, 0, 0)


TRODDEN = (0.40, 0.36, 0.31)


# --- buildings ----------------------------------------------------------------
WALL_H, T, DOOR_W, DOOR_H, PITCH = 3.0, 0.3, 1.4, 2.3, math.radians(35)


def near_segment(px, pz, ax, az, bx, bz):
    dx, dz = bx - ax, bz - az
    t = max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)))
    return math.hypot(px - ax - t * dx, pz - az - t * dz)


def local(x, z, th, lx, lz):
    """World x/z of a point at (lx, lz) in a frame at (x, z) yawed by th (local +z faces (sin th, cos th))."""
    c, s = math.cos(th), math.sin(th)
    return x + lx * c + lz * s, z - lx * s + lz * c


def part(name, m, w, h, d, x, z, th, lx, y, lz, rx=0.0, collide=True):
    wx, wz = local(x, z, th, lx, lz)
    return box(name, m, w, h, d, wx, y, wz, rx=rx, ry=th, collide=collide)


LOG_R = 0.17
_log_meshes = {}


def log_courses(hid, x, z, w, d, th, enterable):
    """Visual stacked logs on the outer wall faces, crossing at the corners, over a stone foundation."""
    def log(name, length, lx, y, lz, along_x):
        key = round(length, 2)
        if key not in _log_meshes:
            _log_meshes[key] = cone_mesh(LOG_R, LOG_R, length, segments=8)
        me = _log_meshes[key]
        wx, wz = local(x, z, th, lx, lz)
        o = bpy.data.objects.new(name, me)
        if not me.materials:
            me.materials.append(mat("logwall", PALETTE["logwall"]))
        col.objects.link(o)
        place(o, wx, y, wz, rx=0.0 if along_x else math.pi / 2, rz=math.pi / 2 if along_x else 0.0, ry=th)

    k = 0
    y = 0.78
    while y < WALL_H - 0.12:
        log(f"{hid}_log{k}_b", w + 0.6, 0, y, -d / 2 - 0.06, True)
        if enterable and y < DOOR_H + 0.1:
            seg = (w - DOOR_W) / 2 + 0.3
            for sx in (-1, 1):
                log(f"{hid}_log{k}_f{sx}", seg, sx * (DOOR_W / 2 + seg / 2 - 0.15), y, d / 2 + 0.06, True)
        else:
            log(f"{hid}_log{k}_f", w + 0.6, 0, y, d / 2 + 0.06, True)
        for sx in (-1, 1):
            log(f"{hid}_log{k}_s{sx}", d + 0.6, sx * (w / 2 + 0.06), y + LOG_R, 0, False)
        y += 2 * LOG_R + 0.02
        k += 1
    seg = (w - DOOR_W) / 2 + 0.15
    fronts = [("fw", seg, 0.5, -(DOOR_W + seg) / 2, d / 2), ("fe", seg, 0.5, (DOOR_W + seg) / 2, d / 2)] if enterable else [("f", w + 0.3, 0.5, 0, d / 2)]
    for nm, pw, pd, lx, lz in [("b", w + 0.3, 0.5, 0, -d / 2), ("w", 0.5, d + 0.3, -w / 2, 0), ("e", 0.5, d + 0.3, w / 2, 0)] + fronts:
        part(f"{hid}_found_{nm}", "stone", pw, 0.6, pd, x, z, th, lx, 0.3, lz, collide=False)


def gable_mesh(depth, rise, t):
    pts = [(-depth / 2, 0), (depth / 2, 0), (0, rise)]
    verts = [(sx * t / 2, -z, y) for sx in (-1, 1) for z, y in pts]
    faces = [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]
    me = bpy.data.meshes.new("gable")
    me.from_pydata(verts, [], faces)
    return me


def house(hid, x, z, w, d, th, enterable, props=(), chimney=False):
    """Simple log house for exterior-only buildings (same greybox style as Morhal's)."""
    y0 = 0.0
    part(f"{hid}_floor", "timber", w, 0.3, d, x, z, th, 0, y0, 0)
    part(f"{hid}_wall_back", "logwall", w, WALL_H, T, x, z, th, 0, WALL_H / 2, -d / 2 + T / 2)
    for side, sx in (("w", -1), ("e", 1)):
        part(f"{hid}_wall_{side}", "logwall", T, WALL_H, d, x, z, th, sx * (w / 2 - T / 2), WALL_H / 2, 0)
        gx, gz = local(x, z, th, sx * (w / 2 - T / 2), 0)
        solid(f"{hid}_gable_{side}", gable_mesh(d, d / 2 * math.tan(PITCH), T), "logwall", gx, WALL_H, gz, ry=th)
    front = d / 2 - T / 2
    if enterable:
        seg = (w - DOOR_W) / 2
        for side, sx in (("w", -1), ("e", 1)):
            part(f"{hid}_wall_front_{side}", "logwall", seg, WALL_H, T, x, z, th, sx * (DOOR_W + seg) / 2, WALL_H / 2, front)
        part(f"{hid}_lintel", "logwall", DOOR_W, WALL_H - DOOR_H, T, x, z, th, 0, (WALL_H + DOOR_H) / 2, front)
        iw, idp = (d - 2 * T, w - 2 * T) if abs(math.sin(th)) > 0.5 else (w - 2 * T, d - 2 * T)
        volume(f"CAM_{hid}", iw, WALL_H, idp, x, WALL_H / 2, z, profile="interior")
    else:
        part(f"{hid}_wall_front", "logwall", w, WALL_H, T, x, z, th, 0, WALL_H / 2, front)
        part(f"{hid}_door", "timber", DOOR_W, DOOR_H, 0.08, x, z, th, 0, DOOR_H / 2, d / 2 + 0.04, collide=False)
    rise = d / 2 * math.tan(PITCH)
    reach = d / 2 + 0.5
    for side, sgn in (("s", 1), ("n", -1)):
        sc = reach / 2
        part(f"{hid}_roof_{side}", "roof", w + 0.8, 0.2, reach / math.cos(PITCH), x, z, th,
             0, WALL_H + rise - sc * math.tan(PITCH) + 0.1, sgn * sc, rx=sgn * PITCH)
    log_courses(hid, x, z, w, d, th, enterable)
    for side, sgn in (("s", 1), ("n", -1)):
        sc = reach / 2
        part(f"{hid}_roofsnow_{side}", "snow", w + 0.6, 0.1, reach / math.cos(PITCH) - 0.15, x, z, th,
             0, WALL_H + rise - sc * math.tan(PITCH) + 0.24, sgn * sc, rx=sgn * PITCH, collide=False)
    if chimney:
        part(f"{hid}_chimney", "stone", 1.0, 5.0, 1.0, x, z, th, w / 2 - 1.5, WALL_H + 2.0, -d / 4, collide=False)
    for i, (m, pw, ph, pd, lx, lz) in enumerate(props):
        part(f"{hid}_prop{i}", m, pw, ph, pd, x, z, th, lx, 0.15 + ph / 2, lz)
    return y0


def buildings():
    # Four enterable houses share the Morhal longhouse kit, varied per role.
    # Wayhouse: innkeeper's house on the west of the road, door facing east.
    build_longhouse(
        "wayhouse", -13, 10, 9, 7, math.pi / 2, seed=61, pitch_deg=42.0, door_side="south",
        door_w=1.4, door_h=2.3, door_hinge="left",
        windows=[dict(side="south", u=-2.1, w=1.05, h=1.05), dict(side="south", u=2.1, w=1.05, h=1.05)],
        wear=0.62, hearth_side="north", hearth_u=-1.2, chimney=True, drift="west",
        table=dict(w=2.4, d=0.9, top=0.95, cx=-0.8, cz=0.2, bench=True), benches=1,
    )
    # Carver's lodge: east of the road, door facing west; marker bench, ledger, account stone.
    build_longhouse(
        "carver", 13, 6, 8.5, 7, -math.pi / 2, seed=67, pitch_deg=40.0, door_side="south",
        door_hinge="right", windows=[dict(side="south", u=-2.1, w=1.05, h=1.05)],
        wear=0.55, hearth_side="north", hearth_u=-1.9, drift="east",
        table=dict(w=1.8, d=0.85, top=0.95, cx=-1.3, cz=-0.2, bench=False), benches=1,
    )
    # Shrine-keeper's cottage: west of the road near the shrine, door facing east.
    build_longhouse(
        "keeper_cottage", -13, -14, 8, 6.5, math.pi / 2, seed=73, pitch_deg=43.0, door_side="south",
        door_hinge="right", windows=[dict(side="south", u=-1.9, w=1.0, h=1.0)],
        wear=0.5, hearth_side="north", hearth_u=-1.6, drift="west",
        table=dict(w=1.4, d=0.8, top=0.94, cx=-1.0, cz=0.1, bench=True), benches=1,
    )
    # Gatehouse: east of the road before the bridge, door facing west.
    build_longhouse(
        "gatehouse", 11, -24, 7.5, 6, -math.pi / 2, seed=71, pitch_deg=39.0, door_side="south",
        door_w=1.3, door_h=2.24, door_hinge="left", windows=[dict(side="south", u=-1.8, w=1.0, h=1.0)],
        wear=0.66, hearth_side="north", hearth_u=-1.4, drift="north",
        table=dict(w=1.5, d=0.8, top=0.94, cx=-1.2, cz=0.2, bench=False), benches=1,
    )
    # Three exterior-only buildings (one kit house each): barn/stable and two cottages.
    house("barn", 17, 19, 9, 6, -math.pi / 2, False)
    house("cottage_a", -20, 22, 7, 6, math.pi / 2, False)
    house("cottage_b", 19, -8, 7, 6, -math.pi / 2, False)
    # Barn lean-to and woodpile on its road side (local +x with th=-pi/2 is world +z).
    bx, bz = 17, 19
    for i, lz in enumerate((-3.0, 3.0)):
        px, pz = local(bx, bz, -math.pi / 2, 4.0, lz)
        cylinder(f"barn_post{i}", "timber", 0.12, 2.3, px, 1.15, pz, segments=8)
    part("barn_leanto_roof", "roof", 3.0, 0.15, 6.6, bx, bz, -math.pi / 2, 4.9, 2.35, 0)
    part("barn_woodpile", "timber", 1.2, 0.9, 3.2, bx, bz, -math.pi / 2, 4.5, 0.45, 0)


# --- hamlet features ------------------------------------------------------------
def features():
    rng = random.Random(17)

    # Stream ribbon: overlapping ice segments following Keth's stream.
    for i, x in enumerate(range(-56, 57, 4)):
        z0, z1 = stream_z(x - 2.0), stream_z(x + 2.0)
        zc = (z0 + z1) / 2
        dz = (z1 - z0) / 4.0
        th = -math.atan2(dz, 1.0)
        box(f"stream_ice{i}", "ice", 6.4, 0.06, 4.7, x, ICE_Y, zc, ry=th, collide=False)
    # Dark water showing through a few cracks.
    for i, (x, z) in enumerate(((-18, stream_z(-18) + 0.4), (-6, stream_z(-6) - 0.5), (14, stream_z(14) + 0.3), (26, stream_z(26) - 0.2), (-32, stream_z(-32) + 0.4))):
        box(f"stream_crack{i}", "water", 2.4, 0.02, 0.9, x, ICE_Y + 0.04, z, ry=0.25 * math.sin(i * 1.7), collide=False)

    # Old bridge over the stream (deck top y = 0.15, steppable from the snow).
    box("bridge_deck", "timber", 4.4, 0.22, 9.6, 0, 0.04, BRIDGE_Z)
    for i, z in enumerate((-30.9, -39.1)):
        box(f"bridge_abutment{i}", "stone", 5.4, 0.9, 1.5, 0, -0.28, z)
    # East parapet (intact, the name cut into its inner face) and west parapet (broken at the middle).
    for i, z in enumerate((-39.0, -36.8, -34.6, -32.4, -31.0)):
        box(f"parapet_e_post{i}", "timber", 0.16, 1.15, 0.16, 2.05, 0.65, z)
    box("parapet_e_rail", "timber", 0.14, 0.14, 8.3, 2.05, 1.12, BRIDGE_Z - 0.1)
    box("parapet_e_plank", "timber", 0.08, 0.82, 8.1, 2.08, 0.6, BRIDGE_Z - 0.1)
    # The carter's name cut into the inner face of the east parapet (visual carving, anchor below).
    for k in range(3):
        box(f"parapet_name{k}", "carving", 0.03, 0.07, 1.35, 2.03, 0.82 - k * 0.15, -32.3, collide=False)
    for i, z in enumerate((-39.0, -37.2, -32.2, -30.9)):
        box(f"parapet_w_post{i}", "timber", 0.16, 1.15, 0.16, -2.05, 0.65, z)
    box("parapet_w_rail_s", "timber", 0.14, 0.14, 2.2, -2.05, 1.12, -38.1)
    box("parapet_w_rail_n", "timber", 0.14, 0.14, 1.9, -2.05, 1.12, -31.9)
    box("parapet_w_plank_s", "timber", 0.08, 0.82, 2.1, -2.08, 0.6, -38.1)
    box("parapet_w_plank_n", "timber", 0.08, 0.82, 1.8, -2.08, 0.6, -31.9)
    # Splintered boards hanging over the gap on the broken side.
    for i, (z, rx, rz) in enumerate(((-34.3, 0.5, 0.1), (-33.9, 0.9, -0.15), (-33.5, 0.3, 0.25))):
        box(f"parapet_w_splinter{i}", "timber", 0.1, 1.0, 0.16, -2.05 - i * 0.05, 0.35, z, rx=rx, ry=rz)
    # North road gate: two posts and a crossbar before the bridge.
    for sx in (-1, 1):
        box(f"gate_post_{'w' if sx < 0 else 'e'}", "timber", 0.26, 2.7, 0.26, sx * 2.5, 1.35, -29.6)
    box("gate_bar", "timber", 5.2, 0.24, 0.22, 0, 2.55, -29.6)

    # Way-shrine: paved yard, inscription slab, four turning stones, row of road-stones.
    sx, sz = SHRINE
    cylinder("shrine_paving", "stone", 4.6, 0.08, sx, 0.04, sz, segments=24, collide=False)
    box("shrine_slab", "pillar", 0.34, 2.5, 1.6, sx, 1.25, sz)
    for k in range(4):
        box(f"shrine_carve{k}", "carving", 0.04, 0.075, 1.05 - 0.12 * (k % 2), sx - 0.19, 1.72 - k * 0.26, sz, collide=False)
    # Four turning stones around the slab.
    for i, (dx, dz) in enumerate(((0, -2.0), (2.0, 0), (0, 2.0), (-2.0, 0))):
        cylinder(f"turning_stone{i}", "stone", 0.55, 1.0, sx + dx, 0.55, sz + dz, segments=12)
        box(f"turning_mark{i}", "carving", 0.34, 0.06, 0.10, sx + dx, 1.06, sz + dz, ry=i * 0.75, collide=False)
    # Row of road-stones; index 2 is the carter's, shaved blank.
    for i in range(5):
        z = -14.2 + i * 1.65
        x = 11.8 + 0.18 * math.sin(i * 1.3)
        box(f"roadstone{i}", "pillar", 0.24, 1.3, 0.68, x, 0.65, z, ry=0.08)
        if i != 2:
            box(f"roadstone{i}_name0", "carving", 0.03, 0.075, 0.44, x - 0.135, 0.92, z, ry=0.08, collide=False)
            box(f"roadstone{i}_name1", "carving", 0.03, 0.075, 0.34, x - 0.135, 0.76, z, ry=0.08, collide=False)
        else:
            for k in range(3):
                box(f"roadstone{i}_chisel{k}", "carving", 0.03, 0.05, 0.30 - k * 0.05, x - 0.135, 1.0 - k * 0.13, z + 0.1 * (k - 1), ry=0.08, collide=False)

    # Sledge wreck in the ice east of the bridge.
    wx, wz = 5.6, -35.2
    box("wreck_runner0", "timber", 3.0, 0.12, 0.14, wx, ICE_Y + 0.16, wz + 0.55, ry=0.35, rx=0.08)
    box("wreck_runner1", "timber", 3.0, 0.12, 0.14, wx - 0.2, ICE_Y + 0.16, wz - 0.55, ry=0.35, rx=0.08)
    for i, off in enumerate((-1.0, 0.0, 1.0)):
        box(f"wreck_cross{i}", "timber", 0.14, 0.12, 1.35, wx + off * 0.94, ICE_Y + 0.28, wz + off * 0.32, ry=0.35)
    box("wreck_shaft", "timber", 2.6, 0.12, 0.14, wx - 1.95, ICE_Y + 0.25, wz + 1.05, ry=0.9, rx=-0.2)
    # Fallen cut stones scattered on the ice and bank.
    for i, (dx, dz, ry, rx) in enumerate(((-0.5, 0.1, 0.4, 0.15), (0.75, -0.35, 1.1, -0.1), (0.15, 0.85, 2.1, 0.2), (1.5, 0.2, 0.7, 0.05))):
        box(f"wreck_stone{i}", "marker", 0.62, 0.95, 0.18, wx + dx, ICE_Y + 0.5 + 0.08 * i, wz + dz, rx=rx, ry=ry)
    # A few silent gate posts / boundary cairn at the north end of the road.
    for i, (cx, cz) in enumerate(((1.8, -45), (-1.6, -46.5), (0.4, -47.5))):
        r = 0.7 - 0.12 * i
        box(f"north_cairn{i}", "rock", r * 2, r * 1.2, r * 2, cx, height(cx, cz) + r * 0.5, cz, ry=i * 0.8)


# --- forest and boundary ------------------------------------------------------
def rocks(rng):
    variants = []
    for s in range(4):
        r = random.Random(100 + s)
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
        for vert in bm.verts:
            n = vert.co.normalized()
            vert.co += n * r.uniform(-0.18, 0.12)
            vert.co.z *= 0.65
        me = bpy.data.meshes.new(f"rock{s}")
        bm.to_mesh(me)
        bm.free()
        me.materials.append(mat("rock", PALETTE["rock"]))
        variants.append(me)
    placed, tries = 0, 0
    while placed < 55 and tries < 2000:
        tries += 1
        a = rng.uniform(0, 2 * math.pi)
        r = rng.uniform(30, 52)
        x, z = r * math.sin(a), r * math.cos(a)
        if near_segment(x, z, 0, 46, 0, -48) < 5:
            continue
        if math.hypot(x - SHRINE[0], z - SHRINE[1]) < 8:
            continue
        if abs(z - stream_z(x)) < 3.6:
            continue
        if math.hypot(x - 17, z - 19) < 6 or math.hypot(x + 20, z - 22) < 6 or math.hypot(x - 19, z + 8) < 6:
            continue
        s = rng.uniform(0.35, 1.3)
        y = height(x, z) + 0.15 * s
        name = f"rock{placed}"
        o = bpy.data.objects.new(name, variants[placed % 4])
        col.objects.link(o)
        o.matrix_world = C @ (Matrix.Translation((x, y, z)) @ Matrix.Rotation(rng.uniform(0, 6.28), 4, "Y") @ Matrix.Diagonal((s * rng.uniform(0.9, 1.4), s, s, 1))) @ C.inverted()
        if s > 0.7 and r < BOUNDARY_R:
            c = bpy.data.objects.new(f"COL_{name}", variants[placed % 4])
            c["surface"] = "stone"
            col.objects.link(c)
            c.matrix_world = o.matrix_world.copy()
        placed += 1


TWIGS = [(195, 45, 435, 320), (670, 40, 960, 378), (315, 410, 655, 795), (650, 460, 980, 850)]


def fir_mesh(seed, height_m=10.0):
    """Branch-card fir (same generator as tools/build_village.py; shares the atlases)."""
    r = random.Random(seed)
    verts, faces, uvs, cols, nors = [], [], [], [], []
    H = height_m * r.uniform(0.9, 1.1)
    base = 1.4 + r.uniform(-0.2, 0.3)

    def card(p0, d, side, length, twig, shade_in, shade_out):
        x0, y0, x1, y1 = TWIGS[twig]
        w = length * (x1 - x0) / (y1 - y0)
        tip = [p0[i] + d[i] * length for i in range(3)]
        quad = [[p0[i] - side[i] * w / 2 for i in range(3)], [p0[i] + side[i] * w / 2 for i in range(3)],
                [tip[i] + side[i] * w / 2 for i in range(3)], [tip[i] - side[i] * w / 2 for i in range(3)]]
        k = len(verts)
        verts.extend(quad)
        faces.append((k, k + 1, k + 2, k + 3))
        vb, vt = 1 - y1 / 1024, 1 - y0 / 1024
        uvs.extend([(x0 / 1024, vb), (x1 / 1024, vb), (x1 / 1024, vt), (x0 / 1024, vt)])
        cols.extend([shade_in, shade_in, shade_out, shade_out])
        for q in quad:
            n = (q[0], q[1], 0.55 * max(0.6, (q[2] - H * 0.35)) / H * 3)
            m = math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2) or 1
            nors.append((n[0] / m, n[1] / m, n[2] / m))

    z = base
    while z < H - 0.6:
        f = (z - base) / (H - base)
        L = (1 - f) * 2.7 * r.uniform(0.85, 1.1) + 0.35
        nb = r.randint(5, 7)
        yaw0 = r.uniform(0, 6.28)
        low = 0.45 + 0.55 * f
        for b in range(nb):
            yaw = yaw0 + b * 2 * math.pi / nb + r.uniform(-0.25, 0.25)
            droop = math.radians(r.uniform(12, 28) + 10 * (1 - f))
            d = (math.cos(yaw) * math.cos(droop), math.sin(yaw) * math.cos(droop), -math.sin(droop))
            hside = (-math.sin(yaw), math.cos(yaw), 0.0)
            p0 = (d[0] * 0.15, d[1] * 0.15, z)
            for tilt in (math.radians(40), math.radians(-40)):
                c_, s_ = math.cos(tilt), math.sin(tilt)
                up = (d[1] * hside[2] - d[2] * hside[1], d[2] * hside[0] - d[0] * hside[2], d[0] * hside[1] - d[1] * hside[0])
                side = tuple(hside[i] * c_ + up[i] * s_ for i in range(3))
                card(p0, d, side, L, r.choice((2, 3)), 0.25 * low, 0.9 * low + 0.1)
            if L > 1.4:
                yaw2 = yaw + r.uniform(-0.3, 0.3)
                d2 = (math.cos(yaw2) * math.cos(droop), math.sin(yaw2) * math.cos(droop), -math.sin(droop) * 1.2)
                p1 = tuple(p0[i] + d[i] * L * 0.45 for i in range(3))
                card(p1, d2, (-math.sin(yaw2), math.cos(yaw2), 0.0), L * 0.65, r.choice((0, 1)), 0.55 * low, low)
        z += r.uniform(0.38, 0.52)
    for k in range(3):
        a = k * math.pi / 3
        card((0, 0, H - 1.3), (0, 0, 1), (math.cos(a), math.sin(a), 0), 1.6, 0, 0.6, 1.0)

    me = bpy.data.meshes.new(f"fir{seed}")
    me.from_pydata(verts, [], faces)
    uv = me.uv_layers.new(name="UVMap")
    for li, loop in enumerate(me.loops):
        uv.data[li].uv = uvs[loop.vertex_index]
    ca = me.color_attributes.new("Col", "BYTE_COLOR", "POINT")
    for i, c in enumerate(cols):
        ca.data[i].color = (c, c, c, 1.0)
    me.color_attributes.active_color = ca
    me.shade_smooth()
    me.normals_split_custom_set_from_vertices(nors)
    me.materials.append(mat("fir_twig", 0x4f6b45))
    return me, H


def forest():
    trunk_me = cone_mesh(0.26, 0.05, 9.0, segments=8)
    trunk_me.materials.append(mat("bark", PALETTE["bark"]))
    firs = [fir_mesh(s) for s in (11, 23, 37, 41)]

    def obj(name, me, x, y, z, s, yaw=0.0):
        o = bpy.data.objects.new(name, me)
        col.objects.link(o)
        o.matrix_world = C @ (Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, "Y") @ Matrix.Diagonal((s, s, s, 1))) @ C.inverted()
        return o

    rng = random.Random(5)
    n = 0
    step = 4.8
    for i in range(-14, 15):
        for j in range(-14, 15):
            x, z = i * step + rng.uniform(-1.7, 1.7), j * step + rng.uniform(-1.7, 1.7)
            r = math.hypot(x, z)
            if not 36 <= r <= 62:
                continue
            if near_segment(x, z, 0, 46, 0, -48) < 6:
                continue
            if abs(z - stream_z(x)) < 4.5:
                continue
            if math.hypot(x - SHRINE[0], z - SHRINE[1]) < 9:
                continue
            if math.hypot(x - 17, z - 19) < 7 or math.hypot(x + 20, z - 22) < 7 or math.hypot(x - 19, z + 8) < 7:
                continue
            s = rng.uniform(0.8, 1.25)
            y = height(x, z)
            obj(f"tree{n}_trunk", trunk_me, x, y + 4.5 * s - 0.1, z, s)
            obj(f"tree{n}_crown", firs[n % 4][0], x, y - 0.1, z, s, yaw=rng.uniform(0, 6.28))
            if r < BOUNDARY_R + 2:
                c = obj(f"COL_tree{n}", trunk_me, x, y + 4.5 * s - 0.1, z, s)
                c["surface"] = "wood"
            n += 1
    rocks(rng)
    seg = 24
    for k in range(seg):
        a = (k + 0.5) / seg * 2 * math.pi
        x, z = BOUNDARY_R * math.sin(a), BOUNDARY_R * math.cos(a)
        collider(f"boundary{k}", box_mesh(2 * math.pi * BOUNDARY_R / seg + 1, 8, 1), "stone", x, 3, z, ry=a)
    return n


# --- interactables, props, spawns ------------------------------------------------
def interactables():
    """INT_ anchors; ids must match src/content/interactables.ts (CI checks both ways)."""
    def at(iid, x, y, z):
        empty(f"INT_{iid}", x, y, z)

    def at_local(iid, hx, hz, th, lx, y, lz):
        x, z = local(hx, hz, th, lx, lz)
        at(iid, x, y, z)

    # Wayhouse: kept place at the inn table.
    at_local("inn_table", -13, 10, math.pi / 2, -0.8, 1.0, 0.2)
    part("prop_inn_cup", "parchment", 0.12, 0.1, 0.12, -13, 10, math.pi / 2, -0.65, 1.0, 0.34, collide=False)
    part("prop_inn_lamp", "dark", 0.08, 0.16, 0.08, -13, 10, math.pi / 2, -1.0, 1.03, 0.32, collide=False)

    # Carver's lodge: unfinished marker on the bench, order ledger, account stone.
    part("prop_marker_blank", "marker", 0.52, 0.08, 0.36, 13, 6, -math.pi / 2, -1.3, 1.02, -0.2, collide=False)
    part("prop_chisel", "timber", 0.05, 0.04, 0.3, 13, 6, -math.pi / 2, -1.0, 0.99, -0.35, collide=False)
    at_local("unfinished_marker", 13, 6, -math.pi / 2, -1.3, 1.02, -0.2)
    part("prop_carver_ledger", "parchment", 0.34, 0.06, 0.26, 13, 6, -math.pi / 2, -0.9, 0.99, -0.5, collide=False)
    at_local("carver_ledger", 13, 6, -math.pi / 2, -0.9, 1.02, -0.5)
    # Account stone: tall slab against the back (east) wall.
    part("prop_account_stone", "pillar", 1.5, 2.2, 0.26, 13, 6, -math.pi / 2, 1.8, 1.25, -2.72)
    for k in range(3):
        part(f"prop_account_carve{k}", "carving", 1.0 - 0.1 * (k % 2), 0.07, 0.03, 13, 6, -math.pi / 2, 1.8, 1.75 - k * 0.28, -2.57, collide=False)
    at_local("account_stone", 13, 6, -math.pi / 2, 1.8, 1.35, -2.5)

    # Gatehouse: the gate log on the desk.
    part("prop_gate_log", "parchment", 0.38, 0.06, 0.28, 11, -24, -math.pi / 2, -1.2, 0.99, 0.2, collide=False)
    at_local("gate_log", 11, -24, -math.pi / 2, -1.2, 1.02, 0.2)

    # Shrine-keeper's cottage: the liturgy leaf on the table.
    part("prop_rite_leaf", "parchment", 0.3, 0.02, 0.22, -13, -14, math.pi / 2, -1.0, 0.98, 0.1, collide=False)
    at_local("rite_leaf", -13, -14, math.pi / 2, -1.0, 1.0, 0.1)

    # Way-shrine: inscription slab (also the turning-stones puzzle anchor) and road-stone.
    sx, sz = SHRINE
    at("shrine_inscription", sx - 0.32, 1.4, sz)
    z_mid = -14.2 + 2 * 1.65
    at("road_stone", 11.5, 0.98, z_mid)

    # Bridge: name carved on the east parapet, sledge wreck in the stream ice.
    at("bridge_name", 1.76, 1.08, -32.3)
    at("sledge_wreck", 5.0, ICE_Y + 0.55, -35.1)


def spawns():
    def spawn(name, x, z, tx, tz):
        empty(f"SPAWN_{name}", x, height(x, z) + 0.05, z, facing=math.atan2(-(tx - x), -(tz - z)))

    spawn("default", 0, 36, 0, 0)
    spawn("shrine", 3.4, -11, 8, -11)
    spawn("wayhouse", -8.2, 10, -9.5, 10)
    spawn("carver", 8.2, 6, 9.5, 6)
    spawn("gatehouse", 6.2, -24, 7.5, -24)
    spawn("keeper", -8.2, -14, -9.5, -14)
    spawn("bridge", 0, -29, 0, -35)
    spawn("wreck", 3.4, -32.5, 5.6, -35.2)

    # Road back to Morhal (always open; Mission 1's leave ending lives in PuzzleSystem).
    volume("TRIG_road", 6.0, 3.0, 4.0, 0, 1.5, 42, zone="village", spawn="default")


terrain()
buildings()
features()
trees = forest()
interactables()
spawns()
os.makedirs("asset-src/levels", exist_ok=True)
smooth_shading()
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath("asset-src/levels/kethven.blend"), compress=True)
out = os.path.join(out_dir, "kethven.glb")
export(out)
print(f"BUILD_OK objects={len(col.objects)} trees={trees} -> {out}")
