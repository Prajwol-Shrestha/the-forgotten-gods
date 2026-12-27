"""
Traveller draft (D-54 B4): an MPFB2 (MakeHuman for Blender) body on MPFB's `game_engine` rig,
with the game's five Quaternius UAL clips retargeted onto it, plus clothing.

Licences: MPFB2 code is GPL-3 (a Blender tool, not shipped); its bundled base mesh, targets and
rigs are CC0, and so are characters made with it. The UAL clips are CC0 (see characters/CREDITS.md).

MPFB lives in an isolated Blender config so the user's own Blender is untouched:
  export BLENDER_USER_RESOURCES=<scratch>/blender_user
  Blender -b --online-mode --command extension sync
  Blender -b --online-mode --command extension install mpfb --enable
Then:
  BLENDER_USER_RESOURCES=<scratch>/blender_user Blender -b --python tools/build_traveller.py -- \
    asset-src/exports/traveller_ual.glb asset-src/exports/traveller.glb

Appearance is deliberately undecided (D-05): neutral MakeHuman macros, face shadowed by a hood.
"""
import math
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService

SRC, OUT = sys.argv[sys.argv.index("--") + 1:][:2]

# Direction child for each bone (same names on both rigs, UAL's 'Head' aside).
DIR_CHILD = {
    "pelvis": "spine_01", "spine_01": "spine_02", "spine_02": "spine_03", "spine_03": "neck_01",
    "neck_01": "head", "thigh_l": "calf_l", "calf_l": "foot_l", "foot_l": "ball_l",
    "thigh_r": "calf_r", "calf_r": "foot_r", "foot_r": "ball_r",
}
for s in "lr":
    DIR_CHILD.update({f"clavicle_{s}": f"upperarm_{s}", f"upperarm_{s}": f"lowerarm_{s}",
                      f"lowerarm_{s}": f"hand_{s}", f"hand_{s}": f"middle_01_{s}"})
    for f in ("thumb", "index", "middle", "ring", "pinky"):
        DIR_CHILD[f"{f}_01_{s}"] = f"{f}_02_{s}"
        DIR_CHILD[f"{f}_02_{s}"] = f"{f}_03_{s}"


def src_name(n):
    return {"head": "Head", "Root": "root"}.get(n, n)


def build_body():
    macro = TargetService.get_default_macro_info_dict()  # all 0.5: neutral, appearance deferred (D-05)
    body = HumanService.create_human(macro_detail_dict=macro)
    rig = HumanService.add_builtin_rig(body, "game_engine")
    return body, rig


def world_rest(arm):
    return {b.name: arm.matrix_world @ b.matrix_local for b in arm.data.bones}


def retarget(src, dst):
    """Bake every action on `src` onto `dst`: per bone, world rotation = D @ A @ T_rest, where
    D is the source bone's world delta from its rest and A aligns the target's rest direction with
    the source's (the rigs differ: A-pose vs T-pose). Pelvis translation scales with leg length."""
    s_rest, t_rest = world_rest(src), world_rest(dst)
    yaw = Matrix.Identity(4)
    # Face the same way: compare where the toes point.
    s_fwd = (s_rest["ball_l"].translation - s_rest["foot_l"].translation)
    t_fwd = (t_rest["ball_l"].translation - t_rest["foot_l"].translation)
    s_fwd.z = t_fwd.z = 0
    if s_fwd.normalized().dot(t_fwd.normalized()) < 0:
        yaw = Matrix.Rotation(math.pi, 4, "Z")
    s_rest = {k: yaw @ v for k, v in s_rest.items()}

    def head(rest, n):
        return rest[n].translation

    align = {}
    order = [b.name for b in dst.data.bones]  # parents come before children
    for n in order:
        b = dst.data.bones[n]
        sn = src_name(n)
        if sn not in s_rest:
            continue
        c = DIR_CHILD.get(n)
        if c and src_name(c) in s_rest:
            td = head(t_rest, c) - head(t_rest, n)
            sd = head(s_rest, src_name(c)) - head(s_rest, sn)
            align[n] = td.rotation_difference(sd)
        else:  # leaf bones inherit their parent's alignment
            align[n] = align.get(b.parent.name, Quaternion()) if b.parent else Quaternion()

    leg_ratio = head(t_rest, "thigh_l").z / head(s_rest, "thigh_l").z
    t_obj_inv = dst.matrix_world.inverted()
    rest_arm = {b.name: b.matrix_local for b in dst.data.bones}
    scene = bpy.context.scene

    for action in list(bpy.data.actions):
        if action.name.endswith("_T"):
            continue
        src.animation_data.action = action
        f0, f1 = (int(round(v)) for v in action.frame_range)
        new = bpy.data.actions.new(action.name + "_T")
        dst.animation_data_create()
        dst.animation_data.action = new
        for f in range(f0, f1 + 1):
            scene.frame_set(f)
            pose_arm = {}
            for n in order:
                pb = dst.pose.bones[n]
                b = pb.bone
                sn = src_name(n)
                if n not in align:
                    basis = Matrix.Identity(4)
                else:
                    s_world = yaw @ src.matrix_world @ src.pose.bones[sn].matrix
                    delta = s_world.to_quaternion() @ s_rest[sn].to_quaternion().inverted()
                    rot = delta @ align[n] @ t_rest[n].to_quaternion()
                    if b.parent:
                        p = b.parent.name
                        chain = pose_arm[p] @ rest_arm[p].inverted() @ rest_arm[n]
                        loc = chain.translation
                    elif n == "pelvis" or not b.parent:
                        loc = rest_arm[n].translation
                    if n == "pelvis":
                        s_loc = (yaw @ src.matrix_world @ src.pose.bones[sn].matrix).translation
                        d = (s_loc - s_rest[sn].translation) * leg_ratio
                        loc = rest_arm[n].translation + (t_obj_inv.to_3x3() @ d)
                    arm_rot = (t_obj_inv.to_quaternion() @ rot)
                    target = Matrix.LocRotScale(loc, arm_rot, None)
                    pose_arm[n] = target
                    if b.parent:
                        p = b.parent.name
                        basis = (pose_arm[p] @ rest_arm[p].inverted() @ rest_arm[n]).inverted() @ target
                    else:
                        basis = rest_arm[n].inverted() @ target
                if n not in pose_arm:
                    pose_arm[n] = (pose_arm[b.parent.name] @ rest_arm[b.parent.name].inverted() @ rest_arm[n] @ basis
                                   if b.parent else rest_arm[n] @ basis)
                pb.matrix_basis = basis
                pb.keyframe_insert("location", frame=f)
                pb.keyframe_insert("rotation_quaternion", frame=f)
        name = action.name
        bpy.data.actions.remove(action)
        new.name = name
        track = dst.animation_data.nla_tracks.new()
        track.name = name
        track.strips.new(name, f0, new)
        dst.animation_data.action = None


# --- clothing ------------------------------------------------------------------
# Garments are offset shells of body regions (they inherit the body's skin weights, so they deform
# with it and cannot be poked through), plus a lofted coat skirt. Materials are named for the
# runtime texture sets in character.ts: cloth_wool, cloth_linen, leather, skin, eye.

def category(bone):
    if bone in ("head", "neck_01"):
        return "head"
    if bone.startswith(("hand_", "thumb_", "index_", "middle_", "ring_", "pinky_")):
        return "hand"
    if bone.startswith(("foot_", "ball_")):
        return "foot"
    for prefix, cat in (("calf_", "calf"), ("thigh_", "thigh"), ("upperarm_", "arm"), ("lowerarm_", "arm")):
        if bone.startswith(prefix):
            return cat
    if bone.startswith(("pelvis", "spine_", "clavicle_")):
        return "torso"
    return None


def vertex_categories(obj):
    names = {g.index: g.name for g in obj.vertex_groups}
    out = []
    for v in obj.data.vertices:
        w = {}
        for g in v.groups:
            c = category(names[g.group])
            if c:
                w[c] = w.get(c, 0.0) + g.weight
        out.append(w)
    return out


def dominant(w):
    return max(w, key=w.get) if w else None


def material(name, rgb):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, 1.0)
    m.use_nodes = True
    m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*rgb, 1.0)
    return m


def keep_faces(obj, keep):
    """Delete every face whose index is not in `keep`, then loose verts."""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index not in keep], context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(obj.data)
    bm.free()


def interior(obj, faces):
    """The faces of `faces` that do not touch its border (safe to hide under a garment)."""
    outside_verts = {i for f in obj.data.polygons if f.index not in faces for i in f.vertices}
    return {i for i in faces if not any(v in outside_verts for v in obj.data.polygons[i].vertices)}


def shell(body, rig, keep, name, offset, smooth, mat, wrap=None, ref=None, pre=None):
    """Duplicate the body faces in `keep`, relax them (hides anatomy) and push them out.
    With `wrap`, heavy smoothing is followed by a shrinkwrap that keeps every vertex at least
    `wrap` outside the reference body: convex parts stay on the body, hollows fill (drape)."""
    import bmesh
    obj = body.copy()
    obj.data = body.data.copy()
    obj.name = name
    bpy.context.scene.collection.objects.link(obj)
    for m in list(obj.modifiers):
        if m.type != "ARMATURE":
            obj.modifiers.remove(m)
    keep_faces(obj, keep)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    if pre:
        for v in bm.verts:
            v.co = pre(v.co)
    inner = [v for v in bm.verts if not v.is_boundary]
    for _ in range(smooth):  # volume-preserving, so a coat does not shrink onto the ribs
        bmesh.ops.smooth_laplacian_vert(bm, verts=inner, lambda_factor=0.8, lambda_border=0.0,
                                        use_x=True, use_y=True, use_z=True, preserve_volume=True)
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * offset(v.co)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    if wrap is not None:
        mod = obj.modifiers.new("Drape", "SHRINKWRAP")
        mod.target = ref
        mod.wrap_method = "NEAREST_SURFACEPOINT"
        mod.wrap_mode = "OUTSIDE"
        mod.offset = wrap
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


def faces_where(obj, cats, pred):
    me = obj.data
    return {f.index for f in me.polygons if pred([cats[i] for i in f.vertices], [me.vertices[i].co for i in f.vertices])}


def skirt(rig, body, top, bottom, mat, belt_mat):
    """A lofted coat skirt from the waist to above the knee, weighted pelvis -> thighs."""
    import bmesh
    cats = vertex_categories(body)
    verts = [v.co for v, c in zip(body.data.vertices, cats) if dominant(c) in ("torso", "thigh", "calf") and abs(v.co.x) < 0.3]
    seg, rings = 36, 6
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    grid = []
    for r in range(rings):
        t = r / (rings - 1)
        z = top + (bottom - top) * t
        band = [c for c in verts if abs(c.z - z) < 0.025]
        cy = sum(c.y for c in band) / len(band)
        rx = max(abs(c.x) for c in band) + 0.035 + 0.08 * t   # flare toward the hem
        ry_f = max(cy - c.y for c in band) + 0.04 + 0.09 * t   # front (-Y): room for the stride
        ry_b = max(c.y - cy for c in band) + 0.035 + 0.08 * t  # back
        ring = []
        for s in range(seg):
            a = 2 * math.pi * s / seg
            x, y = math.sin(a), -math.cos(a)  # s=0 is the front
            ring.append(bm.verts.new((rx * x, cy + y * (ry_f if y < 0 else ry_b), z)))
        grid.append(ring)
    bm.verts.index_update()
    for r in range(rings - 1):
        for s in range(seg):
            a, b = grid[r][s], grid[r][(s + 1) % seg]
            c, d = grid[r + 1][(s + 1) % seg], grid[r + 1][s]
            f = bm.faces.new((a, d, c, b))  # outward winding
            for loop, (ss, rr) in zip(f.loops, ((s, r), (s, r + 1), (s + 1, r + 1), (s + 1, r))):
                loop[uv_layer].uv = (ss / seg * 1.1, 1 - rr / (rings - 1) * 0.22)
    me = bpy.data.meshes.new("CoatSkirt")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("CoatSkirt", me)
    bpy.context.scene.collection.objects.link(obj)
    groups = {n: obj.vertex_groups.new(name=n) for n in ("pelvis", "thigh_l", "thigh_r")}
    for v in me.vertices:
        t = (top - v.co.z) / (top - bottom)
        side = max(-1.0, min(1.0, v.co.x / 0.12))  # -1 right .. +1 left (MakeHuman's +X is the left side)
        follow = 0.55 * t * t
        groups["pelvis"].add([v.index], 1 - follow, "REPLACE")
        if side > 0:
            groups["thigh_l"].add([v.index], follow * (0.5 + 0.5 * side), "REPLACE")
            groups["thigh_r"].add([v.index], follow * (0.5 - 0.5 * side), "REPLACE")
        else:
            groups["thigh_r"].add([v.index], follow * (0.5 - 0.5 * side), "REPLACE")
            groups["thigh_l"].add([v.index], follow * (0.5 + 0.5 * side), "REPLACE")
    obj.modifiers.new("Armature", "ARMATURE").object = rig
    obj.parent = rig
    me.materials.append(mat)
    sol = obj.modifiers.new("Thickness", "SOLIDIFY")  # no see-through hem
    sol.thickness = 0.006
    sol.offset = -1
    # Belt: one ring at the waist.
    bm = bmesh.new()
    band = [c for c in verts if abs(c.z - (top + 0.02)) < 0.02]
    cy = sum(c.y for c in band) / len(band)
    rx = max(abs(c.x) for c in band) + 0.03
    ryf = max(cy - c.y for c in band) + 0.03
    ryb = max(c.y - cy for c in band) + 0.03
    ring2 = []
    for h in (top - 0.01, top + 0.04):
        ring2.append([bm.verts.new((rx * math.sin(2 * math.pi * s / seg),
                                    cy - math.cos(2 * math.pi * s / seg) * (ryf if math.cos(2 * math.pi * s / seg) > 0 else ryb), h))
                      for s in range(seg)])
    for s in range(seg):
        bm.faces.new((ring2[0][s], ring2[0][(s + 1) % seg], ring2[1][(s + 1) % seg], ring2[1][s]))
    me2 = bpy.data.meshes.new("Belt")
    bm.to_mesh(me2)
    bm.free()
    belt = bpy.data.objects.new("Belt", me2)
    bpy.context.scene.collection.objects.link(belt)
    belt.vertex_groups.new(name="pelvis").add(list(range(len(me2.vertices))), 1.0, "REPLACE")
    belt.modifiers.new("Armature", "ARMATURE").object = rig
    belt.parent = rig
    me2.materials.append(belt_mat)
    return obj, belt


def decimate(obj, ratio):
    if ratio >= 1:
        return
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new("Decimate", "DECIMATE")
    mod.ratio = ratio
    bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def dress(body, rig):
    import bmesh
    wool = material("cloth_wool", (0.20, 0.17, 0.14))
    linen = material("cloth_linen", (0.36, 0.33, 0.28))
    leather = material("leather", (0.22, 0.14, 0.09))
    skin = material("skin", (0.62, 0.46, 0.38))
    eye = material("eye", (0.05, 0.045, 0.04))
    if body.data.shape_keys:  # bake MakeHuman's targets into the mesh
        bpy.context.view_layer.objects.active = body
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)

    # Keep the eye helpers (they fill the sockets), drop all other helper geometry and the mask.
    names = {g.index: g.name for g in body.vertex_groups}
    eye_verts = {v.index for v in body.data.vertices
                 if any(names[g.group] in ("helper-l-eye", "helper-r-eye") and g.weight > 0.5 for g in v.groups)}
    in_body = {v.index for v in body.data.vertices
               if any(names[g.group] == "body" and g.weight > 0.5 for g in v.groups)}
    keep_faces(body, {f.index for f in body.data.polygons if all(i in in_body or i in eye_verts for i in f.vertices)})
    for m in list(body.modifiers):
        if m.type == "MASK":
            body.modifiers.remove(m)
    names = {g.index: g.name for g in body.vertex_groups}
    eye_verts = {v.index for v in body.data.vertices
                 if any(names[g.group] in ("helper-l-eye", "helper-r-eye") and g.weight > 0.5 for g in v.groups)}
    cats = vertex_categories(body)
    head_z = rig.data.bones["head"].head_local.z
    hem = rig.data.bones["thigh_l"].head_local.z - 0.02  # coat torso ends at the hip; the skirt takes over

    def all_dom(cs, allowed):
        return all(dominant(c) in allowed for c in cs)

    # Undeformed reference for the drape shrinkwrap (rest pose, all faces).
    ref = body.copy()
    ref.data = body.data.copy()
    ref.modifiers.clear()
    bpy.context.scene.collection.objects.link(ref)

    coat_faces = faces_where(body, cats, lambda c, co: all_dom(c, ("torso", "arm"))
                             and not any(x.get("hand", 0) > 0.05 or x.get("head", 0) > 0.3 for x in c))
    # No shrinkwrap here: the body under the coat is deleted, so the heavily smoothed shell may sink
    # anywhere without anything poking through, and convex anatomy is bridged rather than restored.
    # A coat front falls straight from the chest: clamp the torso front to the sternum line first.
    mid = [v.co for v, c in zip(body.data.vertices, cats) if abs(v.co.x) < 0.02 and dominant(c) == "torso"]
    sternum = {}
    for co in mid:
        k = round(co.z * 50)
        sternum[k] = min(sternum.get(k, 9.0), co.y)

    def straight_front(co):
        k = round(co.z * 50)
        if abs(co.x) < 0.17 and k in sternum and co.y < sternum[k] and 1.0 < co.z < 1.45:
            return Vector((co.x, sternum[k], co.z))
        return co

    coat = shell(body, rig, coat_faces, "Coat", lambda co: 0.024, 40, wool, pre=straight_front)

    # Face landmarks from the eye helpers: the hood and scarf leave only an eye band open.
    eyes = [body.data.vertices[i].co for i in eye_verts]
    eye_z = sum(v.z for v in eyes) / len(eyes)
    eye_y = min(v.y for v in eyes)
    hc = Vector((0, eye_y + 0.09, eye_z))  # roughly the middle of the skull at eye height

    def face_opening(p):
        d = p - hc
        return abs(d.x) < 0.062 and d.normalized().y < -0.55 and -0.16 < d.z < 0.04

    def hood_offset(co):
        d = co - hc
        back = min(1.0, max(0.0, d.y) / 0.1)  # fuller at the back of the head
        top = min(1.0, max(0.0, d.z) / 0.1)
        return 0.012 + 0.02 * back + 0.01 * top

    hood_faces = faces_where(body, cats, lambda c, co: all(
        (x.get("head", 0) > 0.2 or (dominant(x) in ("torso", "arm") and p.z > head_z - 0.26)) for x, p in zip(c, co))
        and not all(face_opening(p) for p in co))
    hood = shell(body, rig, hood_faces, "Hood", hood_offset, 30, material("cloth_cloak", (0.16, 0.17, 0.15)), wrap=0.03, ref=ref)

    scarf_faces = faces_where(body, cats, lambda c, co: all(
        p.z < eye_z - 0.028 and (x.get("head", 0) > 0.15 or (dominant(x) == "torso" and p.z > head_z - 0.11))
        for x, p in zip(c, co)))
    scarf = shell(body, rig, scarf_faces, "Scarf", lambda co: 0.004, 16, material("cloth_scarf", (0.30, 0.18, 0.13)),
                  wrap=0.016, ref=ref)

    boot_top = 0.34
    trouser_faces = faces_where(body, cats, lambda c, co: all_dom(c, ("thigh", "calf", "torso"))
                                and all(boot_top - 0.04 < p.z < hem + 0.04 for p in co)
                                and not all_dom(c, ("torso",)) or (all_dom(c, ("torso",)) and all(p.z < hem + 0.04 for p in co)))
    trousers = shell(body, rig, trouser_faces, "Trousers", lambda co: 0.003, 20, linen, wrap=0.01, ref=ref)

    boot_faces = faces_where(body, cats, lambda c, co: all_dom(c, ("foot", "calf")) and all(p.z < boot_top for p in co))
    boots = shell(body, rig, boot_faces, "Boots", lambda co: 0.003, 6, leather, wrap=0.009, ref=ref)

    skirt_obj, belt = skirt(rig, body, hem + 0.06, rig.data.bones["calf_l"].head_local.z + 0.03, wool, leather)

    # Body keeps only what shows: the eye band, the eyes and the (gloved) hands.
    covered = set()
    for faces in (coat_faces, hood_faces, scarf_faces, trouser_faces, boot_faces):
        covered |= interior(body, faces)
    keep_faces(body, {f.index for f in body.data.polygons} - covered)
    bpy.data.objects.remove(ref, do_unlink=True)
    cats = vertex_categories(body)
    body.data.materials.clear()
    for m in (skin, leather, eye, wool, linen):
        body.data.materials.append(m)
    names = {g.index: g.name for g in body.vertex_groups}
    for f in body.data.polygons:  # leftover border faces take the colour of the garment above them
        vs = [body.data.vertices[i] for i in f.vertices]
        cs = [cats[i] for i in f.vertices]
        if all(any(names[g.group] in ("helper-l-eye", "helper-r-eye") for g in v.groups) for v in vs):
            f.material_index = 2
        elif any(face_opening(v.co) for v in vs) and any(x.get("head", 0) > 0.3 for x in cs):
            f.material_index = 0  # the eye band
        elif all_dom(cs, ("hand",)) or all(v.co.z < boot_top + 0.05 for v in vs):
            f.material_index = 1  # gloves; boot cuffs
        elif all(v.co.z < hem + 0.04 for v in vs):
            f.material_index = 4  # trousers
        else:
            f.material_index = 3  # coat

    garments = [coat, hood, scarf, trousers, boots]
    for obj, ratio in ((body, 0.6), (coat, 0.45), (hood, 0.5), (scarf, 0.5), (trousers, 0.4), (boots, 0.4)):
        decimate(obj, ratio)
    for obj in (body, *garments, skirt_obj, belt):
        obj.parent = rig
        for p in obj.data.polygons:
            p.use_smooth = True
    return [*garments, skirt_obj, belt]


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    body, rig = build_body()
    garments = dress(body, rig)
    for pb in rig.pose.bones:
        pb.rotation_mode = "QUATERNION"
    bpy.ops.import_scene.gltf(filepath=SRC)
    src = next(o for o in bpy.data.objects if o.type == "ARMATURE" and o != rig)
    retarget(src, rig)
    keep = [body, rig, *garments]
    for o in list(bpy.data.objects):  # drop the source armature and its mesh
        if o not in keep:
            bpy.data.objects.remove(o, do_unlink=True)
    body.name, rig.name = "Traveller", "TravellerRig"
    bpy.ops.object.select_all(action="DESELECT")
    for o in keep:
        o.select_set(True)
    tris = sum(len(p.vertices) - 2 for o in keep if o.type == "MESH" for p in o.data.polygons)
    print("TRAVELLER_TRIS", tris, {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in keep if o.type == "MESH"})
    bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_apply=True,
                              export_animation_mode="NLA_TRACKS", export_force_sampling=True,
                              export_vertex_color="NONE", export_yup=True)
    print("TRAVELLER_OK", OUT, len(body.data.polygons), "faces")


main()
