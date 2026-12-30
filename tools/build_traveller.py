"""
Traveller (D-54 B4): an MPFB2 (MakeHuman for Blender) body on MPFB's `game_engine` rig,
with the game's five Quaternius UAL clips retargeted onto it, dressed in CC0 MakeHuman
clothing (viking tunic, pants, boots, and a hood) plus a generated scarf covering the
lower face so the protagonist's appearance stays open (D-05 / O-04).

Licences: MPFB2 code is GPL-3 (a Blender tool, not shipped); its bundled base mesh, targets and
rigs are CC0, and so are characters made with it. The UAL clips are CC0. The clothing assets
under `asset-src/characters/makehuman/` are CC0 (see `public/assets/characters/CREDITS.md`).

MPFB lives in an isolated Blender config so the user's own Blender is untouched:
  export BLENDER_USER_RESOURCES=<scratch>/blender_user
  Blender -b --online-mode --command extension sync
  Blender -b --online-mode --command extension install mpfb --enable
Then:
  BLENDER_USER_RESOURCES=<scratch>/blender_user Blender -b --python tools/build_traveller.py -- \
    asset-src/exports/traveller_ual.glb asset-src/exports/traveller.glb

The clothes are loaded directly from the vendored MHCLO files in this repository, so no
MakeHuman asset download is needed after the one-time MPFB install.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, "..", "asset-src", "characters", "makehuman")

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


# --- body helpers ---------------------------------------------------------------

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


def faces_where(obj, cats, pred):
    me = obj.data
    return {f.index for f in me.polygons if pred([cats[i] for i in f.vertices], [me.vertices[i].co for i in f.vertices])}


def shell(body, rig, keep, name, offset, smooth, mat, wrap=None, ref=None):
    """Duplicate the body faces in `keep`, relax them and push them out, then shrinkwrap
    them at least `wrap` outside the body so they drape instead of hugging anatomy."""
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
    inner = [v for v in bm.verts if not v.is_boundary]
    for _ in range(smooth):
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


# --- clothing ------------------------------------------------------------------

CLOTHES = [
    ("toigo_wool_pants", "pants", "cloth_linen"),
    ("punkduck_medieval_boots", "boots", "leather"),
    ("donitz_monk_robe", "robe", "cloth_cloak"),
    ("donitz_monk_robe_hood", "hood", "cloth_cloak"),
]


def texture_material(name, rgb, image, roughness=0.85, normal=None, tint=None):
    """Principled material with an embedded base-colour image (and optional normal map).
    glTF cannot carry the multiply node, so a tint is also written into the material name
    (`<name>__t<rrggbb>`, linear 0..2 scaled by 127.5) and applied at runtime (character.ts)."""
    if tint is not None:
        name = f"{name}__t" + "".join(f"{min(255, round(c * 127.5)):02x}" for c in tint)
    m = material(name, rgb)
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.0
    if image:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(os.path.join(ASSETS, image), check_existing=True)
        tex.interpolation = "Linear"
        if tint is not None:
            mix = nt.nodes.new("ShaderNodeMixRGB")
            mix.blend_type = "MULTIPLY"
            mix.inputs["Fac"].default_value = 1.0
            mix.inputs["Color2"].default_value = (*tint, 1.0)
            nt.links.new(tex.outputs["Color"], mix.inputs["Color1"])
            nt.links.new(mix.outputs["Color"], bsdf.inputs["Base Color"])
        else:
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if normal:
        ntex = nt.nodes.new("ShaderNodeTexImage")
        ntex.image = bpy.data.images.load(os.path.join(ASSETS, normal), check_existing=True)
        ntex.image.colorspace_settings.name = "Non-Color"
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = 0.8
        nt.links.new(ntex.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def load_clothes(body, rig):
    loaded = {}
    for folder, key, _ in CLOTHES:
        mhclo = os.path.join(ASSETS, folder, folder + ".mhclo")
        obj = HumanService.add_mhclo_asset(
            mhclo, body, asset_type="Clothes", subdiv_levels=0, material_type="NONE",
            set_up_rigging=True, interpolate_weights=True, import_subrig=False, import_weights=False)
        obj.name = key.capitalize()
        loaded[key] = obj
        print("CLOTHES", key, len(obj.data.polygons), "polys")
    return loaded


def dress(body, rig, loaded):
    import bmesh
    if body.data.shape_keys:  # bake MakeHuman's targets into the mesh
        bpy.context.view_layer.objects.active = body
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)

    # Face landmarks from the eye helpers: the scarf leaves only an eye band open.
    names = {g.index: g.name for g in body.vertex_groups}
    eye_verts = {v.index for v in body.data.vertices
                 if any(names[g.group] in ("helper-l-eye", "helper-r-eye") and g.weight > 0.5 for g in v.groups)}
    in_body = {v.index for v in body.data.vertices
               if any(names[g.group] == "body" and g.weight > 0.5 for g in v.groups)}
    eyes = [body.data.vertices[i].co for i in eye_verts]
    eye_z = sum(v.z for v in eyes) / len(eyes)
    eye_y = min(v.y for v in eyes)
    hc = Vector((0, eye_y + 0.09, eye_z))  # roughly the middle of the skull at eye height
    head_z = rig.data.bones["head"].head_local.z

    def face_opening(p):
        d = p - hc
        return abs(d.x) < 0.062 and d.normalized().y < -0.55 and -0.16 < d.z < 0.04

    cats = vertex_categories(body)

    def all_dom(cs, allowed):
        return all(dominant(c) in allowed for c in cs)

    # Undeformed reference for the scarf drape shrinkwrap.
    ref = body.copy()
    ref.data = body.data.copy()
    ref.modifiers.clear()
    bpy.context.scene.collection.objects.link(ref)

    # Scarf: lower face, neck and the top of the chest, wrapping under the hood.
    scarf_faces = faces_where(body, cats, lambda c, co: all(
        p.z < eye_z - 0.012 and (x.get("head", 0) > 0.15 or (dominant(x) == "torso" and p.z > head_z - 0.16))
        for x, p in zip(c, co)))
    scarf_mat = material("cloth_scarf", (0.27, 0.15, 0.10))
    scarf = shell(body, rig, scarf_faces, "Scarf", lambda co: 0.004, 14, scarf_mat, wrap=0.012, ref=ref)

    # Materials for the downloaded clothes (textures are embedded in the GLB).
    mats = {
        "pants": texture_material("pants", (0.24, 0.18, 0.14), "toigo_wool_pants/Pants_wool.jpg", 0.95,
                                  tint=(0.42, 0.38, 0.33)),
        "boots": texture_material("boots", (0.26, 0.19, 0.14), "punkduck_medieval_boots/medievalboots.jpg", 0.72,
                                  normal="punkduck_medieval_boots/medievalboots_norm.jpg"),
        # Travelling robe and hood: weathered grey-green wool (the robe texture is brown; tinted).
        "robe": texture_material("robe", (0.22, 0.2, 0.18), "donitz_monk_robe/robe_brown__diffuse.jpg", 0.95,
                                 normal="donitz_monk_robe/robe__normal_gl.jpg", tint=(1.1, 1.22, 1.18)),
        "hood": texture_material("hood", (0.22, 0.2, 0.18), "donitz_monk_robe_hood/robe_brown__diffuse.jpg", 0.95,
                                 normal="donitz_monk_robe_hood/robe__normal_gl.jpg", tint=(1.1, 1.22, 1.18)),
    }
    for key, obj in loaded.items():
        obj.data.materials.clear()
        obj.data.materials.append(mats[key])

    # The MakeHuman clothes have no delete groups, so keep only the skin that is
    # actually visible: the hands and the eye band framed by the hood and scarf.
    cats = vertex_categories(body)

    def hand_face(cs):
        return all(dominant(c) == "hand" for c in cs)

    def eye_band_face(coords):
        return all(eye_z - 0.055 < p.z < eye_z + 0.07 and p.y < eye_y + 0.02 and abs(p.x) < 0.1 for p in coords)

    valid = in_body | eye_verts
    scarf_hidden = interior(body, scarf_faces)
    keep = set()
    for f in body.data.polygons:
        if f.index in scarf_hidden or not all(i in valid for i in f.vertices):
            continue
        vs = [body.data.vertices[i] for i in f.vertices]
        cs = [cats[i] for i in f.vertices]
        coords = [v.co for v in vs]
        if all(i in eye_verts for i in f.vertices) or hand_face(cs) or eye_band_face(coords):
            keep.add(f.index)
    keep_faces(body, keep)
    for m in list(body.modifiers):
        if m.type == "MASK":
            body.modifiers.remove(m)
    bpy.data.objects.remove(ref, do_unlink=True)

    skin = material("skin", (0.52, 0.35, 0.26))
    eye = material("eye", (0.04, 0.035, 0.03))
    body.data.materials.clear()
    body.data.materials.append(skin)
    body.data.materials.append(eye)
    names = {g.index: g.name for g in body.vertex_groups}
    for f in body.data.polygons:
        vs = [body.data.vertices[i] for i in f.vertices]
        if all(any(names[g.group] in ("helper-l-eye", "helper-r-eye") for g in v.groups) for v in vs):
            f.material_index = 1
        else:
            f.material_index = 0

    # Keep every garment inside the 20k character budget (VISUAL_FIDELITY_REVIEW §6).
    garments = [loaded["pants"], loaded["boots"], loaded["robe"], loaded["hood"], scarf]
    for obj, ratio in ((body, 0.6), (loaded["pants"], 0.35), (loaded["boots"], 0.25),
                       (loaded["robe"], 0.3), (loaded["hood"], 0.4), (scarf, 0.32)):
        decimate(obj, ratio)
    for obj in (body, *garments):
        obj.parent = rig
        for p in obj.data.polygons:
            p.use_smooth = True
    return [*garments]


def decimate(obj, ratio):
    if ratio >= 1:
        return
    bpy.context.view_layer.objects.active = obj
    for o in bpy.context.selected_objects:
        o.select_set(False)
    obj.select_set(True)
    mod = obj.modifiers.new("Decimate", "DECIMATE")
    mod.ratio = ratio
    bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def main():
    SRC, OUT = sys.argv[sys.argv.index("--") + 1:][:2]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    body, rig = build_body()
    loaded = load_clothes(body, rig)
    garments = dress(body, rig, loaded)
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


if __name__ == "__main__":
    main()
