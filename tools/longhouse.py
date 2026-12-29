"""
Morhal timber-hall kit (D-54 B2): one parameterised generator for Nythvale log houses.

    build_longhouse(hid, x, z, w, d, th, **options)

The same kit builds every enterable house in the village from parameters (size, roof
pitch, door side, wear, windows, furniture, chimney, snow drift), with no hand edits.

Construction: notched log walls on a two-course stone footing with mortar core, log
gables, steep shingled roof with exposed rafters/purlins/ridge, carved bargeboards and
crossed ridge finials, snow blanket and icicles, framed plank door (open/closed) with
iron hinges/studs/ring, shuttered windows with warm glass, interior floor/beams/hearth
with hanging pot/table/bench, and a snow drift against the windward wall.

Conventions match tools/build_village.py: three.js space (x east, y up, z south),
front wall at local +z, floor top y = 0.15. Visual meshes are merged per material per
house into `<hid>_<material>` objects (the lightmap bake selects `widow_*`); collision
is a single coarse `COL_<hid>` mesh. Coordinates and rotations are deterministic from
`seed`, so rebuilding the village gives identical output.

All geometry is procedural (CC0); textures are the project's existing CC0 Poly Haven
sets mapped at runtime in src/game/surfaces.ts.
"""
import math
import random

import bpy
from mathutils import Matrix, Vector

import greybox as gb

FLOOR_TOP = 0.15
FOOT_H = 0.56
LOG_R = 0.135
WALL_H = 3.1
DOOR_W = 1.35
DOOR_H = 2.28

# New runtime material names (mapped / tuned in ensure_materials + surfaces.ts).
NEW_MATERIALS = dict(
    iron=0x2E2C2A,
    window=0x2A1D14,
    mortar=0x6E6A63,
    ember=0x5A2A10,
)
for _name, _rgb in NEW_MATERIALS.items():
    gb.PALETTE.setdefault(_name, _rgb)
    gb.SURFACE.setdefault(_name, "stone" if _name == "mortar" else "wood")


def ensure_materials():
    """Create/tune kit-only materials once; avoids duplicate material names across houses."""
    iron = gb.mat("iron", gb.PALETTE["iron"])
    bsdf = iron.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.48
    bsdf.inputs["Metallic"].default_value = 0.65
    window = gb.mat("window", gb.PALETTE["window"])
    bsdf = window.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.28
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.56, 0.28, 1)
    bsdf.inputs["Emission Strength"].default_value = 1.35
    ember = gb.mat("ember", gb.PALETTE["ember"])
    bsdf = ember.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.38, 0.12, 1)
    bsdf.inputs["Emission Strength"].default_value = 3.2
    # Mortar is a darker, rougher stone surface (same rock_face set, separate tint).
    gb.mat("mortar", gb.PALETTE["mortar"])


# --- coordinate frames ---------------------------------------------------------
def T(x, y, z):
    return Matrix.Translation((x, y, z))


def Rx(a):
    return Matrix.Rotation(a, 4, "X")


def Ry(a):
    return Matrix.Rotation(a, 4, "Y")


def wall_matrix(side, w, d):
    """House-local frame for a wall: local (u along wall, y up, n outward). Right-handed."""
    if side == "south":  # local +z
        U, N, O = (1, 0, 0), (0, 0, 1), (0, 0, d / 2)
    elif side == "north":  # local -z
        U, N, O = (-1, 0, 0), (0, 0, -1), (0, 0, -d / 2)
    elif side == "east":  # local +x
        U, N, O = (0, 0, -1), (1, 0, 0), (w / 2, 0, 0)
    elif side == "west":  # local -x
        U, N, O = (0, 0, 1), (-1, 0, 0), (-w / 2, 0, 0)
    else:
        raise ValueError(f"unknown side {side!r}")
    return Matrix((
        (U[0], 0.0, N[0], O[0]),
        (U[1], 1.0, N[1], O[1]),
        (U[2], 0.0, N[2], O[2]),
        (0.0, 0.0, 0.0, 1.0),
    ))


def side_length(side, w, d):
    return w if side in ("south", "north") else d


# --- geometry accumulator ------------------------------------------------------
_BOX_FACES = (
    (4, 5, 6, 7),  # +z
    (1, 0, 3, 2),  # -z
    (1, 2, 6, 5),  # +x
    (0, 4, 7, 3),  # -x
    (3, 7, 6, 2),  # +y
    (0, 1, 5, 4),  # -y
)


class Geo:
    """Accumulates primitives in three.js house-local space; merged per material."""

    def __init__(self):
        self.verts = []
        self.faces = []

    def add(self, verts, faces, M=None):
        base = len(self.verts)
        for v in verts:
            p = Vector(v)
            if M is not None:
                p = M @ p
            self.verts.append((p.x, p.y, p.z))
        for f in faces:
            self.faces.append(tuple(base + i for i in f))

    def box(self, center, size, M=None):
        cx, cy, cz = center
        hx, hy, hz = size[0] / 2, size[1] / 2, size[2] / 2
        verts = [
            (cx - hx, cy - hy, cz - hz), (cx + hx, cy - hy, cz - hz),
            (cx + hx, cy + hy, cz - hz), (cx - hx, cy + hy, cz - hz),
            (cx - hx, cy - hy, cz + hz), (cx + hx, cy - hy, cz + hz),
            (cx + hx, cy + hy, cz + hz), (cx - hx, cy + hy, cz + hz),
        ]
        self.add(verts, _BOX_FACES, M)

    def cylinder(self, p0, p1, r0, r1=None, segments=10, caps=True, M=None):
        """Tapered cylinder from p0 to p1 with outward faces and optional end caps."""
        if r1 is None:
            r1 = r0
        a, b = Vector(p0), Vector(p1)
        axis = b - a
        length = axis.length
        if length < 1e-6:
            return
        d = axis / length
        ref = Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))
        u = d.cross(ref)
        u.normalize()
        v = d.cross(u)
        ring0, ring1 = [], []
        for i in range(segments):
            ang = 2 * math.pi * i / segments
            off = u * math.cos(ang) + v * math.sin(ang)
            ring0.append(a + off * r0)
            ring1.append(b + off * r1)
        verts = ring0 + ring1
        faces = []
        for i in range(segments):
            j = (i + 1) % segments
            faces.append((i, j, segments + j, segments + i))
        if caps:
            c0 = len(verts)
            verts.append(a)
            c1 = len(verts)
            verts.append(b)
            for i in range(segments):
                j = (i + 1) % segments
                faces.append((c0, j, i))
                faces.append((c1, segments + i, segments + j))
        self.add(verts, faces, M)

    def quad(self, pts, M=None):
        """Single quad, CCW seen from the front."""
        self.add(pts, ((0, 1, 2, 3),), M)

    def torus(self, center, R, r, major=8, minor=4, M=None):
        """Low-poly ring in the local XY plane (axis +Z), used for iron door rings."""
        verts = []
        for i in range(major):
            a = 2 * math.pi * i / major
            for j in range(minor):
                b = 2 * math.pi * j / minor
                rr = R + r * math.cos(b)
                verts.append((center[0] + rr * math.cos(a), center[1] + rr * math.sin(a), center[2] + r * math.sin(b)))
        faces = []
        for i in range(major):
            ni = (i + 1) % major
            for j in range(minor):
                nj = (j + 1) % minor
                faces.append((i * minor + j, ni * minor + j, ni * minor + nj, i * minor + nj))
        self.add(verts, faces, M)


def subtract_interval(a, b, cuts):
    """[a,b] minus sorted (lo, hi) intervals; returns kept spans (skip tiny slivers)."""
    spans = [(a, b)]
    for lo, hi in sorted(cuts):
        out = []
        for s0, s1 in spans:
            if hi <= s0 or lo >= s1:
                out.append((s0, s1))
            else:
                if lo - s0 > 0.12:
                    out.append((s0, lo))
                if s1 - hi > 0.12:
                    out.append((hi, s1))
        spans = out
    return spans


class Hall:
    """One parameterised Nythvale timber hall, built into the active Blender collection."""

    def __init__(self, hid, x, z, w, d, th, seed=1, pitch_deg=44.0, wall_h=WALL_H,
                 door_side="south", door_u=0.0, door_w=DOOR_W, door_h=DOOR_H, door_open=True,
                 door_hinge="left", windows=(), wear=0.5, enterable=True,
                 hearth_side="north", hearth_u=None, chimney=False, drift=None,
                 table=None, benches=2, furniture=True):
        self.hid, self.x, self.z, self.w, self.d, self.th = hid, x, z, w, d, th
        self.seed = seed
        self.rng = random.Random(seed)
        self.pitch = math.radians(pitch_deg)
        self.wall_h = wall_h
        self.rise = (d / 2) * math.tan(self.pitch)
        self.ridge_y = wall_h + self.rise
        self.eave_over = 0.65
        self.gable_over = 0.46
        self.reach = d / 2 + self.eave_over
        self.slope_len = self.reach / math.cos(self.pitch)
        self.wear = max(0.0, min(1.0, wear))
        self.door_side = door_side
        self.door_u = door_u
        self.door_w, self.door_h = door_w, door_h
        self.door_open = door_open
        self.door_hinge = door_hinge
        self.enterable = enterable
        self.hearth_side = hearth_side
        self.hearth_u = hearth_u
        self.chimney = chimney
        self.drift = drift
        self.table = table
        self.benches = benches
        self.furniture = furniture

        self.windows = []
        for win in windows:
            ww = dict(side=win.get("side", "south"), u=win.get("u", 0.0), w=win.get("w", 1.15),
                      h=win.get("h", 1.15), sill=win.get("sill", 1.32),
                      shutters=win.get("shutters", True), tilt=win.get("tilt", 0.0))
            self.windows.append(ww)

        self.frames = {s: wall_matrix(s, w, d) for s in ("south", "north", "east", "west")}
        self.openings = {s: [] for s in self.frames}
        self.door_opening = (door_u - door_w / 2, door_u + door_w / 2, FLOOR_TOP, FLOOR_TOP + door_h)
        if enterable:
            self.openings[door_side].append(self.door_opening)
        for win in self.windows:
            self.openings[win["side"]].append((win["u"] - win["w"] / 2, win["u"] + win["w"] / 2,
                                               win["sill"], win["sill"] + win["h"]))

        self.geos = {}
        self.col = {"wood": Geo(), "stone": Geo()}
        self.hearth_local = (0.0, 1.0, 0.0)
        ensure_materials()
        self._build()
        self._emit()

    # --- accumulators ---------------------------------------------------------
    def g(self, material):
        geo = self.geos.get(material)
        if geo is None:
            geo = self.geos[material] = Geo()
        return geo

    def cbox(self, surface, center, size, M=None):
        self.col[surface].box(center, size, M)

    def roof_matrix(self, sgn):
        """Right-handed roof-local frame: x along ridge, y upslope (0 at ridge, -Lz at eave), z out."""
        c, s = math.cos(self.pitch), math.sin(self.pitch)
        if sgn > 0:  # south half (+z)
            X, Y, Z = (1, 0, 0), (0, s, -c), (0, c, s)
        else:  # north half (-z); x flipped so the frame stays right-handed
            X, Y, Z = (-1, 0, 0), (0, s, c), (0, c, -s)
        return Matrix((
            (X[0], Y[0], Z[0], 0.0),
            (X[1], Y[1], Z[1], self.ridge_y),
            (X[2], Y[2], Z[2], 0.0),
            (0.0, 0.0, 0.0, 1.0),
        ))

    # --- construction ---------------------------------------------------------
    def _build(self):
        self._build_footing()
        self._build_log_walls()
        self._build_floor_and_interior()
        self._build_roof()
        self._build_door()
        for i, win in enumerate(self.windows):
            self._build_window(i, win)
        self._build_chimney()
        self._build_drift()
        self._build_collision()

    def _build_footing(self):
        stone = self.g("stone")
        mortar = self.g("mortar")
        for side in ("south", "north", "east", "west"):
            M = self.frames[side]
            L = side_length(side, self.w, self.d)
            lo, hi = -L / 2 - 0.06, L / 2 + 0.06
            if side in ("east", "west"):
                lo, hi = -L / 2 + 0.20, L / 2 - 0.20
            cuts = []
            if self.enterable and side == self.door_side:
                du0, du1, _, _ = self.door_opening
                cuts.append((du0 - 0.04, du1 + 0.04))
            spans = subtract_interval(lo, hi, cuts)
            for s0, s1 in spans:
                # Dark recessed mortar core between the stone faces.
                mortar.box(((s0 + s1) / 2, FOOT_H / 2, -0.02), (s1 - s0, FOOT_H - 0.04, 0.34), M)
            for course, (yc, ch) in enumerate(((0.15, 0.27), (0.43, 0.25))):
                for s0, s1 in spans:
                    length = s1 - s0
                    if length < 0.2:
                        continue
                    n_blocks = max(1, int(round(length / (0.62 if course == 0 else 0.70))))
                    weights = [self.rng.uniform(0.78, 1.22) for _ in range(n_blocks)]
                    total = sum(weights)
                    gap = 0.022
                    used = gap * (n_blocks - 1)
                    u = s0
                    for i, wt in enumerate(weights):
                        bw = (length - used) * wt / total
                        depth = 0.46 + self.rng.uniform(-0.025, 0.03)
                        n_off = 0.035 + self.rng.uniform(-0.018, 0.022)
                        dy = self.rng.uniform(-0.008, 0.008)
                        # slightly darker/smaller stones at the outer edges of each course
                        stone.box((u + bw / 2, yc + dy, n_off), (max(0.12, bw - gap), ch, depth), M)
                        u += bw
        # Threshold step: a flat stone slab level with the floor at the open door.
        if self.enterable:
            M = self.frames[self.door_side]
            du = self.door_u
            stone.box((du, 0.075, 0.13), (self.door_w + 0.34, 0.15, 0.70), M)

    def _build_log_walls(self):
        logs = self.g("logwall")
        step = LOG_R * 2 * 0.9
        base_even = FOOT_H + LOG_R + 0.02
        corner_ext = 0.34
        for side in ("south", "north", "east", "west"):
            M = self.frames[side]
            L = side_length(side, self.w, self.d)
            odd = side in ("east", "west")
            y = base_even + (step / 2 if odd else 0.0)
            n = -LOG_R
            while y <= self.wall_h - 0.04:
                cuts = []
                for (u0, u1, y0, y1) in self.openings[side]:
                    if y + LOG_R > y0 and y - LOG_R < y1:
                        cuts.append((u0, u1))
                spans = subtract_interval(-L / 2 - corner_ext, L / 2 + corner_ext, cuts)
                for s0, s1 in spans:
                    r = LOG_R * (1 + self.rng.uniform(-0.05, 0.05))
                    dy = self.rng.uniform(-0.006, 0.006)
                    logs.cylinder((s0, y + dy, n), (s1, y + dy, n), r, r, segments=10, M=M)
                y += step
        # Gable triangles: the short walls' log courses continue up under the roof slope.
        for side in ("east", "west"):
            M = self.frames[side]
            n = -LOG_R
            y = base_even + step / 2
            while y <= self.wall_h - 0.04:
                y += step
            while y < self.ridge_y - LOG_R * 0.4:
                frac = max(0.0, (self.ridge_y - y) / self.rise)
                length = self.d * frac * 1.03
                if length < 0.34:
                    break
                r = LOG_R * (1 + self.rng.uniform(-0.05, 0.05))
                dy = self.rng.uniform(-0.005, 0.005)
                logs.cylinder((-length / 2, y + dy, n), (length / 2, y + dy, n), r, r, segments=10, M=M)
                y += step
        # Wall plates under the eaves (timber tie, covers the top log gaps).
        timber = self.g("timber")
        for sgn in (-1, 1):
            timber.box((0, self.wall_h + 0.02, sgn * (self.d / 2 - 0.16)),
                       (self.w + 2 * self.gable_over - 0.12, 0.17, 0.24))
        # Interior ceiling tie beams across the span, at regular bays.
        bays = max(2, int(round(self.w / 3.2)))
        tie_h = 0.19
        for i in range(1, bays):
            bx = -self.w / 2 + self.w * i / bays
            timber.box((bx, self.wall_h - 0.11, 0), (0.17, tie_h, self.d + 0.16))
            for sz in (-1, 1):
                timber.box((bx, self.wall_h - 0.34, sz * self.d * 0.29),
                           (0.12, 0.34, 0.12))

    def _build_floor_and_interior(self):
        timber = self.g("timber")
        stone = self.g("stone")
        # Floor slab: top at y = 0.15 (steppable from the snow), 0.30 thick like the greybox.
        timber.box((0, 0.0, 0), (self.w, 0.30, self.d))
        self.cbox("wood", (0, 0.0, 0), (self.w, 0.30, self.d))
        if self.enterable:
            M = self.frames[self.door_side]
            self.cbox("wood", (self.door_u, 0.0, 0.20), (self.door_w + 0.25, 0.30, 0.68), M)
        if self.furniture:
            if self.table:
                self._build_table(self.table)
            self._build_hearth()
        # A low bench along a side wall (away from the hearth) for the smaller homes.
        if self.furniture and self.benches:
            self._build_wall_bench()

    def _build_table(self, spec):
        timber = self.g("timber")
        tw, td = spec.get("w", 1.6), spec.get("d", 0.90)
        top = spec.get("top", 0.95)
        cx, cz = spec.get("cx", 0.0), spec.get("cz", 0.0)
        # Top slab and trestle legs.
        timber.box((cx, top - 0.035, cz), (tw, 0.07, td))
        leg_h = top - 0.07 - FLOOR_TOP
        lx, lz = tw / 2 - 0.16, td / 2 - 0.14
        for sx in (-1, 1):
            for sz in (-1, 1):
                timber.box((cx + sx * lx, FLOOR_TOP + leg_h / 2, cz + sz * lz),
                           (0.11, leg_h, 0.11))
            timber.box((cx + sx * lx, FLOOR_TOP + leg_h * 0.38, cz),
                       (0.06, 0.09, td - 0.18))
        # One long stretcher between the trestles.
        timber.box((cx, FLOOR_TOP + leg_h * 0.38, cz), (tw - 0.30, 0.08, 0.10))
        self.cbox("wood", (cx, (FLOOR_TOP + top) / 2, cz), (tw, top - FLOOR_TOP, td))
        if spec.get("bench", True):
            # Bench on the north side of the table (door approaches stay clear).
            bz = cz - td / 2 - 0.27
            bw = min(tw + 0.25, tw)
            timber.box((cx, FLOOR_TOP + 0.38, bz), (bw, 0.065, 0.36))
            for sx in (-1, 1):
                timber.box((cx + sx * (bw / 2 - 0.18), FLOOR_TOP + 0.19, bz),
                           (0.10, 0.38, 0.30))
            self.cbox("wood", (cx, FLOOR_TOP + 0.20, bz), (bw, 0.40, 0.36))

    def _build_wall_bench(self):
        timber = self.g("timber")
        # Along a wall clear of both the door and the hearth, offset toward a corner.
        opp = {"south": "north", "north": "south", "east": "west", "west": "east"}
        side = opp[self.door_side]
        if side == self.hearth_side:
            side = "west" if side in ("south", "north") else "north"
        M = self.frames[side]
        L = side_length(side, self.w, self.d)
        u = -L / 2 + 1.45
        n = -0.62
        bw = 2.1
        timber.box((u, FLOOR_TOP + 0.38, n), (bw, 0.065, 0.36), M)
        for sgn in (-1, 1):
            timber.box((u + sgn * (bw / 2 - 0.18), FLOOR_TOP + 0.19, n),
                       (0.10, 0.38, 0.30), M)
        self.cbox("wood", (u, FLOOR_TOP + 0.20, n), (bw, 0.40, 0.36), M)

    def _build_hearth(self):
        stone = self.g("stone")
        timber = self.g("timber")
        iron = self.g("iron")
        dark = self.g("dark")
        ember = self.g("ember")
        side = self.hearth_side
        M = self.frames[side]
        L = side_length(side, self.w, self.d)
        u = self.hearth_u if self.hearth_u is not None else (-L / 2 + 1.35)
        # Hearth pad and stone fire surround; n negative = into the room.
        stone.box((u, FLOOR_TOP + 0.06, -0.66), (1.65, 0.12, 0.98), M)
        stone.box((u, FLOOR_TOP + 0.56, -0.38), (1.42, 1.12, 0.22), M)  # back
        for sgn in (-1, 1):
            # Side piers built from two rough blocks each.
            for k in range(2):
                h = 0.36 if k == 0 else 0.38
                yc = FLOOR_TOP + 0.12 + (0.18 if k == 0 else 0.55)
                stone.box((u + sgn * 0.64, yc, -0.62 + (0.02 if k else -0.01)),
                          (0.28, h, 0.86), M)
        stone.box((u, FLOOR_TOP + 0.90, -0.60), (1.40, 0.22, 0.94), M)  # stone lintel
        stone.box((u, FLOOR_TOP + 1.52, -0.40), (1.05, 0.98, 0.30), M)  # hood to ceiling
        # Firebox recess and logs.
        dark.box((u, FLOOR_TOP + 0.51, -0.74), (0.84, 0.74, 0.44), M)
        for k in range(3):
            du = (k - 1) * 0.20 + self.rng.uniform(-0.04, 0.04)
            r = 0.065 + self.rng.uniform(-0.012, 0.012)
            n0 = -0.66 + self.rng.uniform(-0.05, 0.05)
            n1 = -0.66 + self.rng.uniform(-0.05, 0.05)
            Mlog = M @ T(u + du, FLOOR_TOP + 0.20 + k * 0.04, 0)
            dark.cylinder((-0.36, 0.0, n0), (0.36, 0.0, n1), r, r, segments=7, M=Mlog)
        for k in range(5):
            ember.box((u + self.rng.uniform(-0.28, 0.28), FLOOR_TOP + 0.24,
                       -0.72 + self.rng.uniform(-0.10, 0.10)),
                      (0.11, 0.06, 0.10), M)
        # Crane: upright post, arm across the fire, iron hook rod and hanging cauldron.
        post_u = u - 0.98
        timber.box((post_u, FLOOR_TOP + 0.84, -0.66), (0.12, 1.68, 0.12), M)
        timber.box((u - 0.46, FLOOR_TOP + 1.66, -0.72), (1.12, 0.11, 0.12), M)
        timber.box((post_u + 0.17, FLOOR_TOP + 1.46, -0.68), (0.46, 0.09, 0.09),
                   M @ Ry(0) @ Rx(0))
        # diagonal brace
        brace = M @ T(post_u + 0.20, FLOOR_TOP + 1.4, -0.67) @ Matrix.Rotation(math.radians(-42), 4, "Z")
        timber.box((0, 0, 0), (0.46, 0.08, 0.08), brace)
        iron.cylinder((u, FLOOR_TOP + 1.60, -0.72), (u, FLOOR_TOP + 1.34, -0.72),
                      0.014, 0.014, segments=5, M=M)
        pot_y = FLOOR_TOP + 0.86
        iron.cylinder((u, pot_y, -0.72), (u, pot_y + 0.10, -0.72), 0.15, 0.20,
                      segments=9, caps=False, M=M)
        iron.cylinder((u, pot_y + 0.10, -0.72), (u, pot_y + 0.30, -0.72), 0.20, 0.17,
                      segments=9, caps=False, M=M)
        iron.cylinder((u, pot_y + 0.28, -0.72), (u, pot_y + 0.30, -0.72), 0.19, 0.19,
                      segments=9, caps=True, M=M)
        iron.cylinder((u, pot_y, -0.72), (u, pot_y + 0.02, -0.72), 0.15, 0.15,
                      segments=9, caps=True, M=M)
        handle = M @ T(u, pot_y + 0.43, -0.72)
        iron.torus((0, 0, 0), 0.14, 0.018, major=8, minor=3, M=handle)
        self.hearth_local = tuple(M @ Vector((u, FLOOR_TOP + 0.85, -0.70)))

    # --- roof -----------------------------------------------------------------
    def _sloped_board(self, g, xg, sgn, v0, v1, height, thick, lift=0.05):
        """Vertical board under a gable roof edge, extruded in x (bargeboard)."""
        s, c = math.sin(self.pitch), math.cos(self.pitch)
        dz, dy = sgn * c, -s
        xL, xR = xg - thick / 2, xg + thick / 2
        def top(v):
            return (self.ridge_y + dy * v + lift, dz * v)
        y0, z0 = top(v0)
        y1, z1 = top(v1)
        verts = [
            (xL, y0, z0), (xL, y0 - height, z0), (xL, y1, z1), (xL, y1 - height, z1),
            (xR, y0, z0), (xR, y0 - height, z0), (xR, y1, z1), (xR, y1 - height, z1),
        ]
        faces = [
            (0, 1, 3, 2), (4, 6, 7, 5),   # side faces
            (0, 2, 6, 4), (1, 5, 7, 3),   # top and bottom edges
            (0, 4, 5, 1), (2, 3, 7, 6),   # end caps
        ]
        if sgn < 0:
            faces = [tuple(reversed(f)) for f in faces]
        g.add(verts, faces)

    def _build_roof(self):
        roof = self.g("roof")
        timber = self.g("timber")
        stone = self.g("stone")
        carving = self.g("carving")
        roof_len = self.w + 2 * self.gable_over
        Lz = self.slope_len
        rows = max(5, int(round(Lz / 0.82)))
        ridge = self.ridge_y

        for sgn in (1, -1):
            M = self.roof_matrix(sgn)
            # Roof deck and its coarse collision slab.
            roof.box((0, -Lz / 2, 0), (roof_len, Lz, 0.12), M)
            self.cbox("wood", (0, -Lz / 2, 0), (roof_len, Lz, 0.12), M)
            # Overlapping shingle courses, split into irregular tabs.
            for i in range(rows):
                y_bot = -Lz + (i / rows) * Lz
                y_top = min(0.02, y_bot + Lz / rows + 0.13)
                z_top = 0.112 + i * 0.0034
                z_bot = 0.060
                x = -roof_len / 2 - 0.025
                while x < roof_len / 2 + 0.018:
                    tw = self.rng.uniform(0.50, 0.86)
                    x0 = x + 0.006
                    x1 = min(x + tw - 0.006, roof_len / 2 + 0.018)
                    if x1 - x0 < 0.12:
                        break
                    jy = self.rng.uniform(-0.024, 0.024)
                    yb = y_bot + jy if i > 0 else y_bot + self.rng.uniform(-0.006, 0.012)
                    yt = min(0.035, y_top + self.rng.uniform(-0.018, 0.018))
                    zt = z_top + self.rng.uniform(-0.006, 0.007)
                    # Top face (outward +z) and down-slope lip face.
                    roof.quad([(x0, yb, zt), (x1, yb, zt), (x1, yt, zt), (x0, yt, zt)], M)
                    roof.quad([(x0, yb, zt), (x0, yb, z_bot), (x1, yb, z_bot), (x1, yb, zt)], M)
                    x += tw
            # Rafters under the deck.
            nr = max(3, int(round(roof_len / 1.05)) + 1)
            for k in range(nr):
                xr = -roof_len / 2 + 0.22 + (roof_len - 0.44) * k / (nr - 1)
                timber.box((xr, -Lz / 2, -0.115), (0.075, Lz - 0.05, 0.14), M)
            # Exposure of the snow blanket and icicles along the eave.
            self._roof_snow(sgn, M, roof_len, Lz)
            self._icicles(sgn, roof_len)
            # Bargeboards with notched trim blocks along each gable edge.
            for gx in (-1, 1):
                xb = gx * (roof_len / 2 - 0.055)
                self._sloped_board(carving, xb, sgn, -0.42, Lz + 0.04, 0.24, 0.085, lift=0.07)
                for f in (0.18, 0.46, 0.74):
                    v = Lz * f
                    vy = ridge + (-math.sin(self.pitch)) * v + 0.07 - 0.13
                    vz = sgn * math.cos(self.pitch) * v
                    carving.box((xb + gx * 0.0, vy, vz), (0.10, 0.10, 0.10))
            pass

        # Ridge beam and ridge cap.
        timber.cylinder((-(self.w / 2 + self.gable_over - 0.15), ridge - 0.17, 0),
                        ((self.w / 2 + self.gable_over - 0.15), ridge - 0.17, 0),
                        0.105, 0.105, segments=10)
        roof.cylinder((-(self.w / 2 + self.gable_over - 0.02), ridge + 0.095, 0),
                      ((self.w / 2 + self.gable_over - 0.02), ridge + 0.095, 0),
                      0.085, 0.085, segments=8)
        for sgn in (1, -1):
            for t in (0.50, 0.96):
                z = sgn * t * Lz * math.cos(self.pitch)
                y = ridge - t * Lz * math.sin(self.pitch) - 0.15
                timber.cylinder((-(roof_len / 2 - 0.03), y, z),
                                (roof_len / 2 - 0.03, y, z), 0.075, 0.075, segments=8)

        # Carved gable medallions on both short walls (below the apex).
        for gx in (-1, 1):
            ymed = self.wall_h + self.rise * 0.42
            x0 = gx * (self.w / 2 - 0.02)
            x1 = gx * (self.w / 2 + 0.075)
            timber.cylinder((x0, ymed, 0), (x1, ymed, 0), 0.30, 0.28, segments=12)
            carving.cylinder((gx * (self.w / 2 + 0.07), ymed, 0),
                             (gx * (self.w / 2 + 0.12), ymed, 0), 0.12, 0.10, segments=10)
            for k in range(4):
                a = k * math.pi / 2 + math.pi / 4
                carving.box((gx * (self.w / 2 + 0.10), ymed + 0.20 * math.sin(a), 0.20 * math.cos(a)),
                            (0.05, 0.055, 0.055))

    def _roof_snow(self, sgn, M, roof_len, Lz):
        snow = self.g("snow")
        nx = max(6, int(roof_len / 1.55))
        nv = 5
        ph = 0.7 + (0.9 if sgn > 0 else 3.1) + self.seed * 0.37
        grid_t, grid_b = [], []
        for i in range(nx + 1):
            x = -roof_len / 2 + 0.07 + (roof_len - 0.14) * i / nx
            s_b = 0.075 + 0.055 * math.sin(x * 1.7 + ph) + 0.035 * math.sin(x * 3.9 + ph * 1.3)
            s_b = max(0.03, min(0.20, s_b))
            for j in range(nv + 1):
                v = j / nv
                s = s_b + (0.995 - s_b) * v
                y = -Lz + s * Lz
                wav = 0.85 + 0.15 * math.sin(x * 1.3 + v * 5.2 + ph)
                edge = v * v * (3 - 2 * v)
                thick = 0.018 + 0.155 * edge * wav
                zt = 0.142 + thick
                zb = 0.132
                grid_t.append((x, y, zt))
                grid_b.append((x, y, zb))
        def idx(i, j):
            return i * (nv + 1) + j
        faces = []
        for i in range(nx):
            for j in range(nv):
                a, b, c, d = idx(i, j), idx(i + 1, j), idx(i + 1, j + 1), idx(i, j + 1)
                faces.append((a, b, c, d))                       # top
                faces.append((a + len(grid_t), d + len(grid_t), c + len(grid_t), b + len(grid_t)))  # bottom
                # side skirts
                if j == 0:  # eave edge, normal downslope (-y)
                    faces.append((a, a + len(grid_t), b + len(grid_t), b))
                if j == nv - 1:  # ridge edge (+y)
                    faces.append((a, b, b + len(grid_t), a + len(grid_t)))
                if i == 0:  # left (-x)
                    faces.append((a, d, d + len(grid_t), a + len(grid_t)))
                if i == nx - 1:  # right (+x)
                    faces.append((a, a + len(grid_t), d + len(grid_t), d))
        # Use repeated side faces once per adjacent cell? Only first/last j/i rows add them;
        # for inner i along j=0/nv each cell contributes its perimeter edge, as intended.
        snow.add(grid_t + grid_b, faces, M)

    def _icicles(self, sgn, roof_len):
        ice = self.g("ice")
        y_eave = self.ridge_y - self.slope_len * math.sin(self.pitch)
        z_eave = sgn * self.reach
        x = -roof_len / 2 + self.rng.uniform(0.3, 0.9)
        while x < roof_len / 2 - 0.25:
            if self.rng.random() < 0.72:
                length = self.rng.uniform(0.16, 0.62) * (0.75 + 0.5 * self.wear)
                r = self.rng.uniform(0.022, 0.048)
                y0 = y_eave - 0.02
                ice.cylinder((x, y0, z_eave - sgn * 0.07), (x + self.rng.uniform(-0.03, 0.03), y0 - length, z_eave - sgn * 0.07),
                             r, 0.004, segments=4, caps=False)
            x += self.rng.uniform(0.55, 1.15)

    # --- door and windows -----------------------------------------------------
    def _build_door(self):
        if not self.enterable:
            return
        timber = self.g("timber")
        iron = self.g("iron")
        carving = self.g("carving")
        M = self.frames[self.door_side]
        du, dw, dh = self.door_u, self.door_w, self.door_h
        y0, y1 = FLOOR_TOP, FLOOR_TOP + dh
        # Jambs and lintel cover the cut log ends.
        for sgn in (-1, 1):
            timber.box((du + sgn * (dw / 2 + 0.065), (y0 + y1 + 0.16) / 2, -0.06),
                       (0.17, dh + 0.16, 0.40), M)
        timber.box((du, y1 + 0.12, -0.05), (dw + 0.64, 0.24, 0.44), M)
        # Carved diamond frieze on the outer face of the lintel.
        for k in range(-2, 3):
            cu = du + k * 0.235
            Md = M @ T(cu, y1 + 0.12, 0.195) @ Matrix.Rotation(math.pi / 4, 4, "Z")
            carving.box((0, 0, 0), (0.115, 0.115, 0.035), Md)
        # Door leaf in its own frame: x across the leaf, y up, z thickness.
        leaf_w = dw - 0.10
        leaf_h = dh - 0.05
        thick = 0.055
        hinge_left = self.door_hinge != "right"
        if hinge_left:
            hinge_u = du - dw / 2 + 0.045
            angle = 1.78 if self.door_open else 0.0
        else:
            hinge_u = du + dw / 2 - 0.045
            angle = (math.pi - 1.78) if self.door_open else math.pi
        n_hinge = -0.04
        y_leaf = FLOOR_TOP + 0.02
        ML = M @ T(hinge_u, y_leaf, n_hinge) @ Ry(angle)
        planks = 5
        pw = leaf_w / planks
        for i in range(planks):
            x = (i + 0.5) * pw
            jitter = self.rng.uniform(-0.007, 0.012)
            timber.box((x, leaf_h / 2 + jitter / 2, 0),
                       (pw - 0.007, leaf_h + jitter, thick), ML)
        # Ledges on the inside face, straps and studs on the outside face.
        for ly in (0.33, leaf_h - 0.33):
            timber.box((leaf_w / 2, ly, -thick / 2 - 0.018),
                       (leaf_w - 0.12, 0.125, 0.036), ML)
            iron.box((0.30, ly, thick / 2 + 0.013), (0.58, 0.075, 0.024), ML)
            for sx in (0.09, 0.32, 0.55):
                iron.box((sx, ly, thick / 2 + 0.028), (0.055, 0.055, 0.028), ML)
        # Iron ring handle near the free edge.
        hx = leaf_w - 0.19
        hy = leaf_h * 0.52
        iron.box((hx, hy + 0.06, thick / 2 + 0.012), (0.10, 0.18, 0.022), ML)
        iron.torus((hx, hy - 0.05, thick / 2 + 0.045), 0.085, 0.014, major=8, minor=3, M=ML)
        self.cbox("wood", (leaf_w / 2, leaf_h / 2, 0), (leaf_w, leaf_h, 0.085), ML)

    def _build_window(self, idx, win):
        timber = self.g("timber")
        iron = self.g("iron")
        glass = self.g("window")
        M = self.frames[win["side"]]
        u, ww, wh, sill = win["u"], win["w"], win["h"], win["sill"]
        y0, y1 = sill, sill + wh
        ym = (y0 + y1) / 2
        for sgn in (-1, 1):
            timber.box((u + sgn * (ww / 2 + 0.06), ym, -0.06),
                       (0.14, wh + 0.18, 0.36), M)
        timber.box((u, y1 + 0.09, -0.05), (ww + 0.44, 0.18, 0.38), M)
        timber.box((u, y0 - 0.065, 0.03), (ww + 0.48, 0.13, 0.46), M)
        # Recessed warm pane and timber mullions on both faces (the pane is a thin box, so
        # the outer bars would otherwise be hidden from inside the room).
        glass.box((u, ym, -0.14), (ww - 0.02, wh - 0.02, 0.035), M)
        for nz in (-0.075, -0.19):
            timber.box((u, ym, nz), (0.055, wh - 0.02, 0.07), M)
            timber.box((u, ym, nz), (ww - 0.02, 0.055, 0.07), M)
        if not win["shutters"]:
            return
        sw = ww / 2 + 0.06
        sh = wh + 0.16
        yb = y0 - 0.07
        n_sh = 0.175
        tilt = 0.085
        for side_sgn in (-1, 1):
            hinge_u = u + side_sgn * (ww / 2 + 0.055)
            if side_sgn > 0:
                MS = M @ T(hinge_u, yb, n_sh) @ Ry(-tilt)
            else:
                MS = M @ T(hinge_u, yb, n_sh) @ Ry(math.pi + tilt)
            parts = 3
            pw = sw / parts
            for i in range(parts):
                timber.box(((i + 0.5) * pw, sh / 2, 0),
                           (pw - 0.006, sh + self.rng.uniform(-0.012, 0.012), 0.045), MS)
            for ly in (sh * 0.24, sh * 0.76):
                timber.box((sw / 2, ly, 0.034), (sw - 0.07, 0.10, 0.032), MS)
                iron.box((0.17, ly, 0.058), (0.34, 0.052, 0.018), MS)
                iron.box((0.07, ly, 0.072), (0.055, 0.055, 0.028), MS)

    # --- chimney, snow drift, collision, output -------------------------------
    def _build_chimney(self):
        if not self.chimney:
            return
        stone = self.g("stone")
        dark = self.g("dark")
        snow = self.g("snow")
        side = self.hearth_side
        M = self.frames[side]
        L = side_length(side, self.w, self.d)
        u = self.hearth_u if self.hearth_u is not None else (-L / 2 + 1.35)
        top = self.ridge_y + 0.86
        y = 0.0
        while y < top:
            t = y / top
            width = 1.08 - 0.30 * t
            depth = 0.88 - 0.24 * t
            nc = depth / 2 - 0.03  # hug the wall, taper toward the ridge
            ch = min(0.33, top - y)
            wig = self.rng.uniform(-0.035, 0.035)
            stone.box((u + self.rng.uniform(-0.015, 0.015), y + ch / 2, nc + wig * 0.3),
                      (width + wig, ch - 0.018, depth + self.rng.uniform(-0.03, 0.03)), M)
            y += 0.33
        nc = 0.72 / 2 - 0.03
        stone.box((u, top + 0.07, nc), (0.92, 0.14, 0.72), M)
        dark.box((u, top + 0.145, nc), (0.42, 0.035, 0.30), M)
        snow.box((u + 0.12, top + 0.19, nc + 0.04), (0.52, 0.10, 0.36), M)
        self.cbox("stone", (u, 1.5, 0.42), (1.02, 3.0, 0.80), M)

    def _build_drift(self):
        if not self.drift:
            return
        snow = self.g("snow")
        side = self.drift
        if side == self.door_side:
            return
        M = self.frames[side]
        L = side_length(side, self.w, self.d)
        H = 0.58 + 0.42 * self.wear
        width = 1.35 + 0.35 * self.wear
        n_start = 0.16
        nu, nt = 10, 5
        span = L * 0.82
        ph = self.seed * 0.71 + (1.3 if side in ("north", "east") else 2.1)
        verts = []
        for i in range(nu + 1):
            un = i / nu
            u = -span / 2 + span * un
            env = math.sin(math.pi * un) ** 0.55
            env *= 0.82 + 0.18 * math.sin(un * 7.1 + ph)
            for j in range(nt + 1):
                t = j / nt
                fall = (1 - t) ** 1.7
                h = H * env * fall * (0.86 + 0.14 * math.sin(un * 9.3 + t * 3.1 + ph))
                nn = n_start + t * width
                verts.append((u, h + 0.015, nn))
        faces = []
        for i in range(nu):
            for j in range(nt):
                a = i * (nt + 1) + j
                b = i * (nt + 1) + j + 1
                c = (i + 1) * (nt + 1) + j + 1
                d = (i + 1) * (nt + 1) + j
                faces.append((a, b, c, d))
        snow.add(verts, faces, M)

    def _build_collision(self):
        # Wall shell: coarse boxes around the perimeter, with the door opening cut out.
        for side in ("south", "north", "east", "west"):
            M = self.frames[side]
            L = side_length(side, self.w, self.d)
            lo, hi = -L / 2 - 0.05, L / 2 + 0.05
            thick = 0.52
            n_c = 0.02
            if self.enterable and side == self.door_side:
                du0, du1, dy0, dy1 = self.door_opening
                for a, b in ((lo, du0), (du1, hi)):
                    if b - a > 0.05:
                        self.cbox("wood", ((a + b) / 2, self.wall_h / 2, n_c),
                                  (b - a, self.wall_h, thick), M)
                htop = self.wall_h - dy1
                if htop > 0.05:
                    self.cbox("wood", ((du0 + du1) / 2, dy1 + htop / 2, n_c),
                              (du1 - du0, htop, thick), M)
            else:
                self.cbox("wood", (0, self.wall_h / 2, n_c), (hi - lo, self.wall_h, thick), M)

    def _emit(self):
        Mworld = gb.C @ T(self.x, 0, self.z) @ Ry(self.th) @ gb.C.inverted()

        def mesh_obj(name, geo, material=None):
            me = bpy.data.meshes.new(name)
            me.from_pydata([(x, -z, y) for (x, y, z) in geo.verts], [], geo.faces)
            me.update()
            if material is not None:
                me.materials.append(gb.mat(material, gb.PALETTE[material]))
            ob = bpy.data.objects.new(name, me)
            gb.col.objects.link(ob)
            ob.matrix_world = Mworld
            return ob

        for material, geo in self.geos.items():
            if not geo.faces:
                continue
            mesh_obj(f"{self.hid}_{material}", geo, material)
        for surface, geo in self.col.items():
            if not geo.faces:
                continue
            name = f"COL_{self.hid}" if surface == "wood" else f"COL_{self.hid}_{surface}"
            ob = mesh_obj(name, geo)
            ob["surface"] = surface

        if self.enterable:
            iw0 = self.w - 0.62
            idp0 = self.d - 0.62
            if abs(math.sin(self.th)) > 0.5:
                iw0, idp0 = idp0, iw0
            hgt = self.wall_h - 0.06
            gb.volume(f"CAM_{self.hid}", iw0, hgt, idp0, self.x, hgt / 2, self.z, profile="interior")
        if self.furniture:
            lx, ly, lz = self.hearth_local
            c, s = math.cos(self.th), math.sin(self.th)
            wx, wz = self.x + lx * c + lz * s, self.z - lx * s + lz * c
            gb.empty(f"LIGHT_{self.hid}", wx, ly, wz, kind="hearth")


def build_longhouse(hid, x, z, w, d, th, **options):
    """Build one parameterised Nythvale timber hall; see module docstring."""
    return Hall(hid, x, z, w, d, th, **options)
