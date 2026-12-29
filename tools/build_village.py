"""
Zone A greybox: the village (Morhal). The layout is a PROPOSAL; see docs/LEVEL_VILLAGE.md.

  Blender -b --factory-startup --python tools/build_village.py -- <out_dir>

Writes <out_dir>/village.glb and asset-src/levels/village.blend. Coordinates are
three.js space: x east, y up, z south (north = -z).
"""
import math
import os
import random
import sys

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
MOUND = (-30.0, -40.0, 15.0, 6.0)   # x, z, radius, height (max slope ~32°, walkable)
LAKE = (42.0, -42.0, 30.0)          # x, z, radius of the basin
ICE_Y = -0.5
BOUNDARY_R = 62.0                   # invisible wall; forest continues beyond


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def height(x, z):
    r = math.hypot(x, z)
    h = (0.6 * math.sin(x * 0.11) * math.cos(z * 0.09) + 0.4 * math.sin(x * 0.05 + z * 0.07)) * smooth((r - 50) / 12)
    mx, mz, mr, mh = MOUND
    d = math.hypot(x - mx, z - mz)
    if d < mr:
        h += mh * 0.5 * (1 + math.cos(math.pi * d / mr))
    # Forest-floor undulation, kept off the village (floors and spawns sit at y = 0).
    h += (0.35 * math.sin(x * 0.53 + 1.3) * math.cos(z * 0.47) + 0.2 * math.sin(x * 1.1 - z * 0.9)) * smooth((r - 34) / 6)
    lx, lz, lr = LAKE
    return h + (-1.2 - h) * smooth((lr - math.hypot(x - lx, z - lz)) / 5)  # basin under the ice, 5 m shore


def terrain(step=1.25, half=72.5):
    n = int(2 * half / step) + 1
    coords = [-half + i * step for i in range(n)]
    verts = [(x, -z, height(x, z)) for z in coords for x in coords]  # Blender axes: (x, -z, y)
    # Counter-clockwise seen from above (rows run south, i.e. Blender -y): normals point up.
    faces = [(j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1)
             for j in range(n - 1) for i in range(n - 1)]
    me = bpy.data.meshes.new("terrain")
    me.from_pydata(verts, [], faces)
    # Trodden ground as vertex colour (multiplies the snow material at runtime): paths are
    # painted into the terrain instead of floating slabs (D-54 B3).
    ca = me.color_attributes.new("Col", "BYTE_COLOR", "POINT")
    for i, (bx, by, _) in enumerate(verts):
        m = trodden(bx, -by)
        ca.data[i].color = tuple(1 + (c - 1) * m for c in TRODDEN) + (1.0,)
    me.color_attributes.active_color = ca
    solid("terrain", me, "terrain", 0, 0, 0)


# Linear multiplier for fully trodden snow (packed, dirty, a little earth showing).
TRODDEN = (0.40, 0.36, 0.31)  # AgX compresses bright snow: anything lighter barely reads


def trodden(x, z):
    """0 = fresh snow, 1 = packed path: the south-west road, the forest path, the well square."""
    road = near_segment(x, z, -4.2, 4.2, -38.5, 38.5)
    path = near_segment(x, z, -34, 4, -47, 2)
    m = max(smooth((3.0 - road) / 2.2), 0.7 * smooth((1.6 - path) / 1.2), 0.45 * smooth((8 - math.hypot(x, z)) / 5))
    wheel = 0.2 * smooth((0.45 - abs(road - 0.8)) / 0.35)  # cart ruts either side of the centre
    # Slow variation only: high-frequency breakup turned the road into dashes on a 1.25 m grid.
    breakup = 0.82 + 0.18 * math.sin(x * 0.23 + 0.4) * math.cos(z * 0.19 - 0.8)
    return min(1.0, (m + wheel * m) * breakup)


# --- buildings -----------------------------------------------------------------
WALL_H, T, DOOR_W, DOOR_H, PITCH = 3.0, 0.3, 1.4, 2.3, math.radians(35)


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
        # Long walls run along local x (front at +z, back at -z); short walls along local z.
        log(f"{hid}_log{k}_b", w + 0.6, 0, y, -d / 2 - 0.06, True)
        if enterable and y < DOOR_H + 0.1:
            seg = (w - DOOR_W) / 2 + 0.3
            for sx in (-1, 1):
                log(f"{hid}_log{k}_f{sx}", seg, sx * (DOOR_W / 2 + seg / 2 - 0.15), y, d / 2 + 0.06, True)
        else:
            log(f"{hid}_log{k}_f", w + 0.6, 0, y, d / 2 + 0.06, True)
        for sx in (-1, 1):
            log(f"{hid}_log{k}_s{sx}", d + 0.6, sx * (w / 2 + 0.06), y + LOG_R, 0, False)  # offset half a log: notched corners
        y += 2 * LOG_R + 0.02
        k += 1
    # Stone foundation course.
    seg = (w - DOOR_W) / 2 + 0.15
    fronts = [("fw", seg, 0.5, -(DOOR_W + seg) / 2, d / 2), ("fe", seg, 0.5, (DOOR_W + seg) / 2, d / 2)] if enterable else [("f", w + 0.3, 0.5, 0, d / 2)]
    for nm, pw, pd, lx, lz in [("b", w + 0.3, 0.5, 0, -d / 2), ("w", 0.5, d + 0.3, -w / 2, 0), ("e", 0.5, d + 0.3, w / 2, 0)] + fronts:
        part(f"{hid}_found_{nm}", "stone", pw, 0.6, pd, x, z, th, lx, 0.3, lz, collide=False)


def gable_mesh(depth, rise, t):
    """Triangular gable in the local ZY plane (base along z), extruded t along x; Blender axes."""
    pts = [(-depth / 2, 0), (depth / 2, 0), (0, rise)]
    verts = [(sx * t / 2, -z, y) for sx in (-1, 1) for z, y in pts]
    faces = [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]  # outward normals
    me = bpy.data.meshes.new("gable")
    me.from_pydata(verts, [], faces)
    return me


def house(hid, x, z, w, d, th, enterable, props=(), chimney=False):
    """Walls, floor, gable roof. Door in the middle of the local +z wall. Returns ground y."""
    y0 = 0.0
    part(f"{hid}_floor", "timber", w, 0.3, d, x, z, th, 0, y0, 0)  # top 0.15: steppable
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
    for side, sgn in (("s", 1), ("n", -1)):  # snow lying on the roof
        sc = reach / 2
        part(f"{hid}_roofsnow_{side}", "snow", w + 0.6, 0.1, reach / math.cos(PITCH) - 0.15, x, z, th,
             0, WALL_H + rise - sc * math.tan(PITCH) + 0.24, sgn * sc, rx=sgn * PITCH, collide=False)
    if chimney:
        part(f"{hid}_chimney", "stone", 1.0, 5.0, 1.0, x, z, th, w / 2 - 1.5, WALL_H + 2.0, -d / 4, collide=False)
    for i, (m, pw, ph, pd, lx, lz) in enumerate(props):
        part(f"{hid}_prop{i}", m, pw, ph, pd, x, z, th, lx, 0.15 + ph / 2, lz)
    return y0


def buildings():
    # Enterable houses: one parameterised Morhal longhouse kit (tools/longhouse.py, D-54 B2).
    # The four homes differ in size, roof pitch, door side/hinge, windows, wear and furniture.
    build_longhouse(
        "widow", 10, 12, 8, 7, math.pi, seed=11, pitch_deg=43.0, door_side="south",
        door_hinge="left", windows=[dict(side="south", u=-2.3, w=1.05, h=1.05)],
        wear=0.78, hearth_side="north", hearth_u=2.4, drift="east",
        table=dict(w=1.5, d=0.86, top=0.95, cx=0.0, cz=0.1, bench=True), benches=2,
    )
    build_longhouse(
        "forgotten", -13, 8, 8, 7, math.pi / 2, seed=23, pitch_deg=41.0, door_side="south",
        door_hinge="right", windows=[dict(side="south", u=-2.3, w=1.05, h=1.05)],
        wear=0.34, hearth_side="north", drift="north",
        table=dict(w=1.5, d=0.86, top=0.95, cx=0.0, cz=0.1, bench=True), benches=1,
    )
    build_longhouse(
        "elder", 2, 26, 18, 8, math.pi, seed=37, pitch_deg=44.0, door_side="south",
        door_u=0.0, door_w=1.5, door_h=2.38, door_hinge="left",
        windows=[dict(side="south", u=-3.1, w=1.15, h=1.12, sill=1.32),
                 dict(side="south", u=3.1, w=1.15, h=1.12, sill=1.32)],
        wear=0.42, hearth_side="north", hearth_u=-7.0, chimney=True, drift="east",
        table=dict(w=5.4, d=0.95, top=0.97, cx=0.0, cz=-0.25, bench=True), benches=2,
    )
    build_longhouse(
        "hall", -10, -18, 12, 9, 0.0, seed=53, pitch_deg=45.0, door_side="south",
        door_u=0.0, door_w=1.45, door_h=2.34, door_hinge="right",
        windows=[dict(side="south", u=-3.3, w=1.12, h=1.10, sill=1.32),
                 dict(side="south", u=3.3, w=1.12, h=1.10, sill=1.32)],
        wear=0.56, hearth_side="north", hearth_u=-4.0, chimney=True, drift="west",
        table=dict(w=3.0, d=0.95, top=0.95, cx=0.0, cz=0.2, bench=True), benches=2,
    )
    # Exterior-only houses stay greybox for this benchmark (B2 is one hero kit).
    house("hunter", 30, 16, 7, 6, -math.pi / 2, False)
    house("house_a", 20, -4, 7, 6, -math.pi / 2, False)
    house("house_b", -22, 24, 7, 6, math.pi / 2, False)
    # Hunter's lean-to on the lodge's south side (local +x with th = -pi/2 is world +z).
    hx, hz, th = 30, 16, -math.pi / 2
    for i, lz in enumerate((-2.5, 2.5)):
        px, pz = local(hx, hz, th, 6.0, lz)
        cylinder(f"hunter_post{i}", "timber", 0.12, 2.3, px, 1.15, pz, segments=8)
    part("hunter_leanto_roof", "roof", 3.0, 0.15, 6.0, hx, hz, th, 4.9, 2.35, 0)
    part("hunter_woodpile", "timber", 1.2, 0.9, 3.0, hx, hz, th, 4.5, 0.45, 0)
    # Waystation: open shelter by the road (open side faces the road).
    wx, wz, wth = -28, 36, -3 * math.pi / 4
    y = height(wx, wz)
    for i, (lx, lz) in enumerate(((-2, 1.4), (2, 1.4), (-2, -1.4), (2, -1.4))):
        px, pz = local(wx, wz, wth, lx, lz)
        cylinder(f"waystation_post{i}", "timber", 0.15, 2.6, px, y + 1.3, pz, segments=8)
    part("waystation_back", "timber", 4.4, 2.4, 0.2, wx, wz, wth, 0, y + 1.2, -1.5)
    part("waystation_roof", "roof", 5.0, 0.2, 3.6, wx, wz, wth, 0, y + 2.75, 0, rx=-0.15)
    part("waystation_bench", "timber", 3.0, 0.45, 0.5, wx, wz, wth, 0, y + 0.22, -1.0)


# --- village features --------------------------------------------------------
def features():
    cylinder("well", "stone", 1.2, 0.9, 0, 0.45, 0)
    cylinder("well_water", "dark", 0.85, 0.02, 0, 0.91, 0, collide=False)
    # Stone channel from the well toward the mound (lore: how the forgetting spreads).
    ex, ez = -23.5, -28.7
    L = math.hypot(ex, ez)
    th = math.atan2(ex / L, ez / L)
    for side, sx in (("w", -0.55), ("e", 0.55)):
        part(f"channel_kerb_{side}", "stone", 0.25, 0.22, 12, 0, 0, th, sx, 0.11, 8)
    part("channel_water", "dark", 0.85, 0.02, 12, 0, 0, th, 0, 0.03, 8, collide=False)
    part("channel_grate", "dark", 1.4, 0.3, 0.6, 0, 0, th, 0, 0.15, 14.2)
    # The road from the south-west edge to the well is painted into the terrain (trodden()).
    # Burial ground: 4 rows of markers + standing stones around the mound.
    rng = random.Random(11)
    for row in range(4):
        for c in range(5):
            mx_, mz_ = -16 + c * 2.2, -28 - row * 2.2
            tilt, yaw = rng.uniform(-0.12, 0.12), rng.uniform(-0.15, 0.15)
            named = row == 0 or (row == 1 and c == 0)  # worn-away names the lantern can reveal
            box(f"marker_{row}_{c}", "marker", 0.6, 0.9, 0.15, mx_, 0.45, mz_, rx=0.0 if named else tilt, ry=yaw)
            if named:
                # RAKE layer: shallow carved lines on the south face, invisible unless lit by the raised lantern.
                for k, (w, y) in enumerate(((0.38, 0.68), (0.30, 0.56), (0.34, 0.44))):
                    o = part(f"marker_{row}_{c}_name{k}", "carving", w, 0.045, 0.012, mx_, mz_, yaw, 0, y, 0.081, collide=False)
                    o["RAKE"] = 1
    mx, mz, mr, _ = MOUND
    for i, a in enumerate((-45, -15, 15, 40)):
        sx, sz = mx + 18 * math.sin(math.radians(a)), mz + 18 * math.cos(math.radians(a))
        box(f"standing_stone{i}", "pillar", 1.0, 3.2, 0.6, sx, height(sx, sz) + 1.3, sz, ry=math.radians(a))
    # Sanctuary entrance at the mound's foot, facing the burial ground; TRIG_ leads into Zone B.
    a = math.radians(30)
    ex, ez = mx + 13 * math.sin(a), mz + 13 * math.cos(a)
    y = height(ex, ez)
    for side, sx in (("w", -1.3), ("e", 1.3)):
        part(f"sanctuary_pillar_{side}", "pillar", 0.7, 3.4, 0.7, ex, ez, a, sx, y + 1.2, 0)
    part("sanctuary_lintel", "pillar", 3.4, 0.6, 0.8, ex, ez, a, 0, y + 3.1, 0)
    part("sanctuary_door", "dark", 1.9, 2.6, 0.3, ex, ez, a, 0, y + 1.0, -0.2)
    part("sanctuary_apron", "stone", 4.0, 0.5, 2.5, ex, ez, a, 0, y - 0.25, 1.3)  # top flush with the ground at the door: steppable
    tx, tz = local(ex, ez, a, 0, 0.5)
    volume("TRIG_sanctuary", 2.0, 2.6, 1.6, tx, y + 1.45, tz, zone="sanctuary", spawn="default")
    sx, sz = local(ex, ez, a, 0, 3.5)
    empty("SPAWN_sanctuary_door", sx, height(sx, sz) + 0.2, sz, facing=math.atan2(-math.sin(a), -math.cos(a)))
    # Lake: ice sheet, fishing huts, the broken-ice site.
    lx, lz, lr = LAKE
    cylinder("ice", "ice", lr, 0.2, lx, ICE_Y - 0.1, lz, segments=48)
    for i, (hx, hz, th) in enumerate(((30, -30, 0.6), (38, -24, -0.3), (24, -38, 1.9))):
        box(f"icehut{i}", "timber", 2.4, 2.2, 2.4, hx, ICE_Y + 1.1, hz, ry=th)
        box(f"icehut{i}_roof", "roof", 2.9, 0.2, 2.9, hx, ICE_Y + 2.3, hz, ry=th)
        part(f"icehut{i}_door", "dark", 0.8, 1.7, 0.06, hx, hz, th, 0, ICE_Y + 0.85, 1.23, collide=False)
    volume("TRIG_lake_shore", 50, 8, 50, 40, 0, -40, ambience="lake")  # ambience zone over the shore and ice
    bx, bz = 44, -38
    cylinder("broken_ice_water", "water", 3.5, 0.02, bx, ICE_Y + 0.01, bz, segments=20, collide=False)
    for i in range(9):
        a = i / 9 * 2 * math.pi + rng.uniform(-0.2, 0.2)
        box(f"ice_shard{i}", "ice", 1.4, 0.15, 0.9, bx + 3.9 * math.sin(a), ICE_Y + 0.15, bz + 3.9 * math.cos(a),
            rx=rng.uniform(0.3, 0.6), ry=a)
    # Optional stone circle in a western forest clearing.
    cx, cz = -52, 2
    y = height(cx, cz)
    for i in range(7):
        a = i / 7 * 2 * math.pi
        box(f"circle_stone{i}", "pillar", 0.8, 1.8, 0.5, cx + 5 * math.sin(a), y + 0.8, cz + 5 * math.cos(a), ry=a)
    box("circle_carving", "stone", 1.2, 1.2, 0.6, cx, y + 0.5, cz, ry=0.4)


# --- forest and boundary ------------------------------------------------------
def near_segment(px, pz, ax, az, bx, bz):
    dx, dz = bx - ax, bz - az
    t = max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)))
    return math.hypot(px - ax - t * dx, pz - az - t * dz)


def rocks(rng):
    """Boulders: displaced icospheres, a few variants, scattered at the forest edge, shore and mound foot."""
    variants = []
    for s in range(4):
        r = random.Random(100 + s)
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
        for vert in bm.verts:
            n = vert.co.normalized()
            vert.co += n * r.uniform(-0.18, 0.12)
            vert.co.z *= 0.65  # flattened
        me = bpy.data.meshes.new(f"rock{s}")
        bm.to_mesh(me)
        bm.free()
        me.materials.append(mat("rock", PALETTE["rock"]))
        variants.append(me)
    lx, lz, lr = LAKE
    mx, mz, mr, _ = MOUND
    placed = 0
    tries = 0
    while placed < 70 and tries < 2000:
        tries += 1
        a = rng.uniform(0, 2 * math.pi)
        r = rng.uniform(30, 60)
        x, z = r * math.sin(a), r * math.cos(a)
        if near_segment(x, z, -44, 44, -26, 26) < 6 or near_segment(x, z, -34, 4, -47, 2) < 3:
            continue
        if math.hypot(x - lx, z - lz) < lr - 1 or math.hypot(x - mx, z - mz) < mr - 2:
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


# Twig regions in the CC0 Poly Haven fir_tree_01 twig atlas (px in a 1024 image, top-left origin):
# (x0, y0, x1, y1); each twig points up, its stem at the bottom centre.
TWIGS = [(195, 45, 435, 320), (670, 40, 960, 378), (315, 410, 655, 795), (650, 460, 980, 850)]


def fir_mesh(seed, height_m=10.0):
    """Branch-card fir (D-54 B3): whorls of drooping branches, two crossed photo-twig cards each,
    outer cards on long branches. Vertex colour = occlusion (dark at the trunk and low down),
    custom normals point out of the canopy so the cards light like a volume, not flat planes.
    Blender axes (z up), origin at the ground."""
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
        for q in quad:  # canopy normal: out from the axis, tilted up
            n = (q[0], q[1], 0.55 * max(0.6, (q[2] - H * 0.35)) / H * 3)
            m = math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2) or 1
            nors.append((n[0] / m, n[1] / m, n[2] / m))

    z = base
    while z < H - 0.6:
        f = (z - base) / (H - base)
        L = (1 - f) * 2.7 * r.uniform(0.85, 1.1) + 0.35
        nb = r.randint(5, 7)
        yaw0 = r.uniform(0, 6.28)
        low = 0.45 + 0.55 * f  # lower whorls sit in more shade
        for b in range(nb):
            yaw = yaw0 + b * 2 * math.pi / nb + r.uniform(-0.25, 0.25)
            droop = math.radians(r.uniform(12, 28) + 10 * (1 - f))
            d = (math.cos(yaw) * math.cos(droop), math.sin(yaw) * math.cos(droop), -math.sin(droop))
            hside = (-math.sin(yaw), math.cos(yaw), 0.0)
            p0 = (d[0] * 0.15, d[1] * 0.15, z)
            for tilt in (math.radians(40), math.radians(-40)):
                # side vector rotated about the branch axis: crossed cards give volume from the side
                c_, s_ = math.cos(tilt), math.sin(tilt)
                up = (d[1] * hside[2] - d[2] * hside[1], d[2] * hside[0] - d[0] * hside[2], d[0] * hside[1] - d[1] * hside[0])
                side = tuple(hside[i] * c_ + up[i] * s_ for i in range(3))
                card(p0, d, side, L, r.choice((2, 3)), 0.25 * low, 0.9 * low + 0.1)
            if L > 1.4:  # outer spray on long branches, slightly off-axis
                yaw2 = yaw + r.uniform(-0.3, 0.3)
                d2 = (math.cos(yaw2) * math.cos(droop), math.sin(yaw2) * math.cos(droop), -math.sin(droop) * 1.2)
                p1 = tuple(p0[i] + d[i] * L * 0.45 for i in range(3))
                card(p1, d2, (-math.sin(yaw2), math.cos(yaw2), 0.0), L * 0.65, r.choice((0, 1)), 0.55 * low, low)
        z += r.uniform(0.38, 0.52)
    for k in range(3):  # leader: upright crossed cards at the top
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

    rng = random.Random(7)
    lx, lz, lr = LAKE
    mx, mz, mr, _ = MOUND
    n = 0
    step = 4.6
    for i in range(-16, 17):
        for j in range(-16, 17):
            x, z = i * step + rng.uniform(-1.6, 1.6), j * step + rng.uniform(-1.6, 1.6)
            r = math.hypot(x, z)
            if not 38 <= r <= 67:
                continue
            if math.hypot(x - lx, z - lz) < lr + 2 or math.hypot(x - mx, z - mz) < mr + 2:
                continue
            if near_segment(x, z, -44, 44, -26, 26) < 9:   # road + waystation
                continue
            if near_segment(x, z, -34, 4, -47, 2) < 2.2 or math.hypot(x + 52, z - 2) < 8:  # path + clearing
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
    # Invisible boundary ring.
    seg = 24
    for k in range(seg):
        a = (k + 0.5) / seg * 2 * math.pi
        x, z = BOUNDARY_R * math.sin(a), BOUNDARY_R * math.cos(a)
        collider(f"boundary{k}", box_mesh(2 * math.pi * BOUNDARY_R / seg + 1, 8, 1), "stone", x, 3, z, ry=a)
    return n


def interactables():
    """INT_ anchors; ids must match src/content/interactables.ts (CI checks both ways)."""
    def at(iid, x, y, z):
        empty(f"INT_{iid}", x, y, z)

    def at_local(iid, hx, hz, th, lx, y, lz):
        x, z = local(hx, hz, th, lx, lz)
        at(iid, x, y, z)

    # Stand-in props so inspect has something to frame (visual only).
    wy = height(-28, 36)
    part("prop_letter", "parchment", 0.25, 0.02, 0.35, -28, 36, -3 * math.pi / 4, 0.6, wy + 0.46, -1.0, collide=False)
    at_local("waystation_letter", -28, 36, -3 * math.pi / 4, 0.6, wy + 0.55, -1.0)
    at("burial_blank_marker", -11.6, 0.8, -28)
    at("burial_chisel_marks", -9.4, 0.8, -32.4)
    mx, mz = MOUND[0], MOUND[1]
    sx, sz = mx + 18 * math.sin(math.radians(15)), mz + 18 * math.cos(math.radians(15))
    at("standing_stone", sx, height(sx, sz) + 1.4, sz)
    for i, lx in enumerate((-0.15, 0.2)):
        cx, cz = local(10, 12, math.pi, lx, 0.1)
        cylinder(f"prop_cup{i}", "parchment", 0.05, 0.1, cx, 1.0, cz, segments=10, collide=False)
    at_local("widow_cups", 10, 12, math.pi, 0, 1.0, 0.05)
    part("prop_portrait_frame", "timber", 0.8, 1.0, 0.05, 10, 12, math.pi, 1.5, 1.7, -3.205, collide=False)
    part("prop_portrait", "parchment", 0.65, 0.85, 0.06, 10, 12, math.pi, 1.5, 1.7, -3.19, collide=False)
    at_local("widow_portrait", 10, 12, math.pi, 1.5, 1.7, -3.12)
    at_local("forgotten_table", -13, 8, math.pi / 2, 0, 1.0, 0)
    part("prop_records", "parchment", 0.5, 0.1, 0.35, -10, -18, 0.0, -1.0, 1.0, 0.5, collide=False)
    part("prop_journal", "timber", 0.3, 0.06, 0.22, -10, -18, 0.0, 1.0, 0.98, 0.5, collide=False)
    at_local("hall_records", -10, -18, 0.0, -1.0, 1.08, 0.5)
    at_local("hall_journal", -10, -18, 0.0, 1.0, 1.08, 0.5)
    part("prop_robes", "parchment", 0.08, 1.2, 0.6, -10, -18, 0.0, -5.67, 1.0, 2.0, collide=False)  # hung on the west wall
    at_local("hall_robes", -10, -18, 0.0, -5.6, 1.3, 2.0)
    part("prop_carvings", "timber", 2.2, 1.0, 0.08, 2, 26, math.pi, 3.0, 1.6, -3.205, collide=False)
    at_local("elder_carvings", 2, 26, math.pi, 3.0, 1.6, -3.12)
    box("prop_nets", "road", 1.4, 0.04, 1.0, 28.6, ICE_Y + 0.02, -28.4, ry=0.5, collide=False)
    at("lake_nets", 28.6, ICE_Y + 0.3, -28.4)
    at("broken_ice", 41.2, ICE_Y + 0.3, -35.2)
    at("well_water", 0, 1.0, 0)
    ex, ez = -23.5, -28.7
    L = math.hypot(ex, ez)
    at("well_channel", ex / L * 14.2, 0.3, ez / L * 14.2)
    at_local("hunter_traps", 30, 16, -math.pi / 2, 4.5, 0.9, 0)
    at("circle_carving", -52, height(-52, 2) + 1.1, 2)


def spawns():
    def spawn(name, x, z, tx, tz):
        empty(f"SPAWN_{name}", x, height(x, z) + 0.05, z, facing=math.atan2(-(tx - x), -(tz - z)))
    spawn("default", -36, 36, 0, 0)
    spawn("well", 3, 4, 0, 0)
    spawn("widow", 10, 6, 10, 12)
    spawn("forgotten", -7, 8, -13, 8)
    spawn("elder", 2, 19, 2, 26)
    spawn("hall", -10, -11, -10, -18)
    spawn("burial", -12, -24, -24, -29)
    spawn("lake", 20, -20, 44, -38)
    spawn("stone_circle", -42, 3, -52, 2)


terrain()
buildings()
features()
trees = forest()
interactables()
spawns()
os.makedirs("asset-src/levels", exist_ok=True)
smooth_shading()  # before saving: the lightmap bake re-exports from the .blend
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath("asset-src/levels/village.blend"), compress=True)
out = os.path.join(out_dir, "village.glb")
export(out)
print(f"BUILD_OK objects={len(col.objects)} trees={trees} -> {out}")
