"""
Zone B greybox: the sanctuary under the burial mound. Room sequence from
VERTICAL_SLICE_PLAN.md §2.1; sizes and placement are a PROPOSAL (docs/LEVEL_SANCTUARY.md).

  Blender -b --factory-startup --python tools/build_sanctuary.py -- <out_dir>

The path runs north (-z) and down: entry -> upper burial hall (relic) -> stairs ->
record niches -> (west) sluice chamber / (north) household-marks door -> ramp ->
lower chamber (combat or avoidance) -> deepest pool.
"""
import math
import os
import sys

import bpy

out_dir = sys.argv[sys.argv.index("--") + 1:][0]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from greybox import *  # noqa: E402,F403

PALETTE.update(sfloor=0x5E5A55, sceil=0x3A3735, swall=0x6E6962, carved=0x8F897E, dark=0x15181B, relic=0xB9A77A)
SURFACE.update(sfloor="stone", sceil="stone", swall="stone", carved="stone", dark="stone", relic="stone")

T = 0.4  # wall thickness


def room(rid, cx, y, cz, w, d, h, doors=None, door_h=3.0):
    """Floor, ceiling, four walls with centred door gaps, and an interior CAM_ volume.
    doors: side ('n','s','e','w') -> gap width, or 'open' for no wall on that side."""
    doors = doors or {}
    box(f"{rid}_floor", "sfloor", w + 2 * T, 0.3, d + 2 * T, cx, y - 0.15, cz)
    box(f"{rid}_ceiling", "sceil", w + 2 * T, 0.3, d + 2 * T, cx, y + h + 0.15, cz)
    for side in "nsew":
        door = doors.get(side)
        if door == "open":
            continue
        horiz = side in "ns"
        length = w + 2 * T if horiz else d
        wx = cx + {"e": w / 2 + T / 2, "w": -w / 2 - T / 2}.get(side, 0)
        wz = cz + {"s": d / 2 + T / 2, "n": -d / 2 - T / 2}.get(side, 0)

        def seg(name, a0, a1, y0, y1):
            mid = (a0 + a1) / 2
            if horiz:
                box(name, "swall", a1 - a0, y1 - y0, T, wx + mid, (y0 + y1) / 2, wz)
            else:
                box(name, "swall", T, y1 - y0, a1 - a0, wx, (y0 + y1) / 2, wz + mid)

        half = length / 2
        if door is None:
            seg(f"{rid}_wall_{side}", -half, half, y, y + h)
        else:
            seg(f"{rid}_wall_{side}_a", -half, -door / 2, y, y + h)
            seg(f"{rid}_wall_{side}_b", door / 2, half, y, y + h)
            if h > door_h:
                seg(f"{rid}_lintel_{side}", -door / 2, door / 2, y + door_h, y + h)
    volume(f"CAM_{rid}", w, h, d, cx, y + h / 2, cz, profile="interior")


def stairs_north(rid, x, y_top, z_start, w, steps, rise, depth):
    """Solid stair columns descending northwards from y_top at z_start."""
    floor = y_top - steps * rise
    for k in range(1, steps):
        top = y_top - k * rise
        box(f"{rid}_step{k}", "carved", w, top - floor, depth, x, (top + floor) / 2, z_start - depth * (k - 0.5))


def build():
    # 1. Entry passage from the mound door. Exit trigger behind the spawn.
    room("entry", 0, 0, -4, 3, 12, 4, {"n": "open"})
    volume("TRIG_exit", 3, 3, 1.2, 0, 1.5, 1.2, zone="village", spawn="sanctuary_door")
    empty("SPAWN_default", 0, 0.05, -1.0, facing=0.0)

    # 2. Upper burial hall with the relic.
    room("hall", 0, 0, -16, 14, 12, 5, {"s": 3, "n": 3})
    box("relic_plinth", "carved", 1.6, 1.0, 1.6, 0, 0.5, -16)
    box("relic", "relic", 0.5, 0.5, 0.5, 0, 1.25, -16, collide=False)
    for i, x in enumerate((-5.5, -2.5, 2.5, 5.5)):
        box(f"hall_bier{i}", "carved", 1.0, 0.7, 2.4, x, 0.35, -19.5)
    empty("SPAWN_hall", 0, 0.05, -11.5, facing=0.0)

    # 3. Stairs down to the record niches (rise 2.5 m).
    room("stairs", 0, -2.5, -26, 3, 8, 6.5, {"s": "open", "n": "open"})
    stairs_north("stairs", 0, 0, -22, 3, 10, 0.25, 0.8)

    # 4. Record niches.
    room("niches", 0, -2.5, -35, 10, 10, 4.5, {"s": 3, "w": 3, "n": 3})
    for i in range(4):
        for j, yy in enumerate((-1.6, -0.4)):
            box(f"niche_{i}_{j}", "dark", 0.3, 0.8, 1.6, 4.8, yy, -31.5 - i * 2.2, collide=False)
    empty("SPAWN_niches", 0, -2.45, -31.5, facing=0.0)

    # 5. Sluice chamber (side branch, west).
    room("sluice_passage", -7.5, -2.5, -35, 5, 3, 3.5, {"e": "open", "w": "open"})
    room("sluice", -17, -2.5, -35, 14, 12, 5, {"e": 3})
    box("sluice_channel_l", "carved", 12, 0.3, 0.3, -17, -2.35, -36.2)
    box("sluice_channel_r", "carved", 12, 0.3, 0.3, -17, -2.35, -33.8)
    box("sluice_water", "dark", 12, 0.02, 2.1, -17, -2.48, -35, collide=False)
    for i, x in enumerate((-12.5, -17, -21.5)):
        box(f"sluice_gate{i}", "carved", 0.4, 2.4, 3.0, x, -1.3, -35)
    empty("SPAWN_sluice", -11, -2.45, -38, facing=math.pi / 2)

    # 6. Household-marks door (puzzle later; open in the greybox).
    room("marks", 0, -2.5, -43, 3, 6, 4, {"s": "open", "n": "open"})
    for i in range(6):  # six mark stones on the lintel's south face
        box(f"mark_stone{i}", "carved", 0.35, 0.35, 0.12, -1.25 + i * 0.5, 1.25, -39.94, collide=False)

    # 7. Ramp down 3 m to the lower chamber.
    slope = math.atan2(3, 12)
    room("ramp", 0, -5.5, -52, 4, 12, 7, {"s": "open", "n": "open"})
    box("ramp_slab", "carved", 4, 0.4, math.hypot(3, 12), 0, -4.0 - 0.2 / math.cos(slope), -52, rx=-slope)

    # 8. Lower chamber (combat or avoidance): pillars for cover.
    room("lower", 0, -5.5, -66, 16, 16, 6, {"s": 4, "n": 3}, door_h=4.0)
    for i, (x, z) in enumerate(((-4, -62), (4, -62), (-4, -70), (4, -70))):
        box(f"lower_pillar{i}", "carved", 1.2, 6, 1.2, x, -2.5, z)
    empty("SPAWN_lower", 0, -5.45, -59.5, facing=0.0)

    # 9. Deepest pool.
    room("pool_tunnel", 0, -5.5, -77, 3, 6, 4, {"s": "open", "n": "open"})
    room("pool", 0, -5.5, -88, 14, 16, 7, {"s": 3})
    cylinder("pool_rim", "carved", 4.0, 0.4, 0, -5.3, -89, segments=32)
    cylinder("pool_water", "dark", 3.6, 0.02, 0, -5.09, -89, segments=32, collide=False)
    empty("SPAWN_pool", 0, -5.45, -81.5, facing=0.0)


def interactables():
    """INT_ anchors; ids must match src/content/interactables.ts (CI checks both ways)."""
    for iid, x, y, z in (
        ("relic", 0, 1.3, -16),
        ("burial_niche", -2.5, 0.8, -19.5),
        ("sealed_records", 4.55, -1.0, -33.7),
        ("sluice_gate", -17, -1.4, -35),
        ("marks_door", 0, -0.9, -39.7),
        ("deep_pool", 0, -4.9, -85.2),
    ):
        empty(f"INT_{iid}", x, y, z)


build()
interactables()
os.makedirs("asset-src/levels", exist_ok=True)
smooth_shading()  # before saving: the lightmap bake re-exports from the .blend
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath("asset-src/levels/sanctuary.blend"), compress=True)
out = os.path.join(out_dir, "sanctuary.glb")
export(out)
print(f"BUILD_OK objects={len(col.objects)} -> {out}")
