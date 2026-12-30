"""
Villagers of Morhal (Mission 1) and Kethven (Mission 2): MPFB2 (MakeHuman for Blender) bodies
dressed in vendored MakeHuman community clothing, hair and skins, on the same `game_engine` rig
and retargeted UAL clips as the traveller
(build_traveller.py). One GLB per character: asset-src/exports/npc_<id>.glb.

  BLENDER_USER_RESOURCES=<scratch>/blender_user Blender -b --python tools/build_characters.py -- \
    asset-src/characters/ual_mannequin.glb asset-src/exports [id ...]

then `npm run assets`. MPFB install: see build_traveller.py. Asset licences (CC0 / CC BY, per
asset) are recorded in public/assets/characters/CREDITS.md. NPC looks are a design choice for
the slice, not canon: roles only, no names (LORE_PROPOSALS §8).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

import build_traveller as bt  # noqa: E402
from bl_ext.blender_org.mpfb.services.humanservice import HumanService  # noqa: E402
from bl_ext.blender_org.mpfb.services.targetservice import TargetService  # noqa: E402

A = bt.ASSETS
RACE_N = {"asian": 0.06, "caucasian": 0.88, "african": 0.06}  # Nythvale: pale northerners, mixed

# Garment: (folder, tint rgb or None). Hair/beard: (folder, tint). Tints multiply the texture.
CHARACTERS = {
    "custodian": dict(
        macros=dict(gender=0.42, age=0.66, muscle=0.45, weight=0.45, height=0.55),
        skin="middleage_caucasian_male", eyes="grey", eyebrows="eyebrow006",
        hair=("short01", (0.42, 0.38, 0.35)),
        clothes=[("toigo_wool_pants", (0.35, 0.33, 0.32)), ("punkduck_winter_boots", None),
                 ("donitz_monk_robe", (0.62, 0.64, 0.68)), ("donitz_monk_robe_hood_down", (0.62, 0.64, 0.68))],
    ),
    "widow": dict(
        macros=dict(gender=0.0, age=0.6, muscle=0.4, weight=0.5, height=0.45),
        skin="middleage_caucasian_female", eyes="bluegreen", eyebrows="eyebrow009",
        hair=("braid01", (0.55, 0.42, 0.32)),
        clothes=[("toigo_shift_dress", (0.42, 0.40, 0.46)), ("punkduck_winter_boots", None),
                 ("mindfront_knitted_sweater_01", (0.34, 0.38, 0.36))],
    ),
    "elder": dict(
        macros=dict(gender=1.0, age=0.96, muscle=0.35, weight=0.55, height=0.45),
        skin="old_caucasian_male", eyes="grey", eyebrows="eyebrow001",
        hair=("short02_grey", (1.0, 0.98, 0.95)), beard=("rehmanpolanski_beard_viking_grey", (1.0, 0.98, 0.95)),
        clothes=[("toigo_wool_pants", (0.42, 0.36, 0.30)), ("punkduck_medieval_boots", None),
                 ("mindfront_knitted_sweater_01", (0.95, 0.9, 0.82))],
    ),
    "hunter": dict(
        macros=dict(gender=1.0, age=0.55, muscle=0.75, weight=0.55, height=0.6),
        skin="middleage_caucasian_male", eyes="brown", eyebrows="eyebrow001",
        hair=("short04", (0.32, 0.22, 0.16)), beard=("rehmanpolanski_beard_viking", (0.36, 0.24, 0.17)),
        clothes=[("toigo_wool_pants", (0.30, 0.27, 0.22)), ("punkduck_medieval_boots", None),
                 ("mindfront_lusekofta", (0.62, 0.58, 0.52))],
    ),
    "child": dict(
        macros=dict(gender=0.3, age=0.16, muscle=0.5, weight=0.5, height=0.5),
        skin="young_caucasian_female", eyes="bluegreen", eyebrows="eyebrow009",
        hair=("ponytail01", (0.75, 0.58, 0.40)),
        clothes=[("toigo_wool_pants", (0.36, 0.30, 0.26)), ("punkduck_winter_boots", None),
                 ("mindfront_lusekofta", None)],
    ),
    # --- Mission 2: Kethven (docs/MISSION2_DESIGN.md) --------------------------
    "innkeeper": dict(
        macros=dict(gender=0.0, age=0.58, muscle=0.42, weight=0.64, height=0.45),
        skin="middleage_caucasian_female", eyes="brown", eyebrows="eyebrow009",
        hair=("braid01", (0.44, 0.32, 0.25)),
        clothes=[("toigo_shift_dress", (0.42, 0.32, 0.27)), ("punkduck_winter_boots", None),
                 ("mindfront_knitted_sweater_01", (0.52, 0.37, 0.29))],
    ),
    "carver": dict(
        macros=dict(gender=1.0, age=0.82, muscle=0.4, weight=0.5, height=0.42),
        skin="old_caucasian_male", eyes="grey", eyebrows="eyebrow001",
        hair=("short02_grey", (0.98, 0.97, 0.94)),
        beard=("rehmanpolanski_beard_viking_grey", (0.98, 0.97, 0.94)),
        clothes=[("toigo_wool_pants", (0.36, 0.33, 0.30)), ("punkduck_medieval_boots", None),
                 ("mindfront_lusekofta", (0.48, 0.44, 0.40))],
    ),
    "warden": dict(
        macros=dict(gender=1.0, age=0.52, muscle=0.72, weight=0.62, height=0.6),
        skin="middleage_caucasian_male", eyes="grey", eyebrows="eyebrow006",
        hair=("short01", (0.27, 0.23, 0.20)), beard=("rehmanpolanski_beard_viking", (0.30, 0.25, 0.22)),
        clothes=[("toigo_wool_pants", (0.28, 0.31, 0.35)), ("punkduck_medieval_boots", None),
                 ("mindfront_knitted_sweater_01", (0.35, 0.41, 0.48))],
    ),
    "shrine_keeper": dict(
        macros=dict(gender=0.0, age=0.72, muscle=0.35, weight=0.46, height=0.44),
        skin="middleage_caucasian_female", eyes="grey", eyebrows="eyebrow009",
        hair=("braid01", (0.86, 0.84, 0.80)),
        clothes=[("toigo_shift_dress", (0.38, 0.42, 0.46)), ("punkduck_winter_boots", None),
                 ("mindfront_knitted_sweater_01", (0.46, 0.50, 0.55))],
    ),
}

BUDGET = 18000  # triangles per character (asset test cap: 20k)
KEEP_CLIPS = ("Idle_Loop",)


def mhmat_textures(folder):
    """(diffuse, normal) file names from the folder's .mhmat (relative to A)."""
    mat = next(f for f in os.listdir(os.path.join(A, folder)) if f.endswith(".mhmat"))
    tex = {}
    for line in open(os.path.join(A, folder, mat), encoding="utf-8", errors="ignore"):
        parts = line.split()
        if len(parts) >= 2 and parts[0] in ("diffuseTexture", "normalmapTexture"):
            name = os.path.basename(parts[1])
            jpg = os.path.splitext(name)[0] + ".jpg"  # vendored opaque textures are JPEG
            if not os.path.exists(os.path.join(A, folder, name)) and os.path.exists(os.path.join(A, folder, jpg)):
                name = jpg
            if os.path.exists(os.path.join(A, folder, name)):
                tex[parts[0]] = f"{folder}/{name}"
    return tex.get("diffuseTexture"), tex.get("normalmapTexture")


def alpha_material(name, image, tint):
    """Hair/brow/beard cards: texture alpha drives the BSDF alpha (exported as glTF alpha)."""
    m = bt.texture_material(name, tint, image, 0.6, tint=tint)
    nt = m.node_tree
    tex = next(n for n in nt.nodes if n.type == "TEX_IMAGE")
    nt.links.new(tex.outputs["Alpha"], nt.nodes["Principled BSDF"].inputs["Alpha"])
    return m


def add_asset(body, folder, asset_type):
    path = os.path.join(A, folder, folder + ".mhclo")
    if not os.path.exists(path):
        path = os.path.join(A, folder, next(f for f in os.listdir(os.path.join(A, folder)) if f.endswith(".mhclo")))
    obj = HumanService.add_mhclo_asset(path, body, asset_type=asset_type, subdiv_levels=0, material_type="NONE",
                                       set_up_rigging=True, interpolate_weights=True, import_subrig=False,
                                       import_weights=False)
    obj.data.materials.clear()
    return obj


def covered_faces(body, garments, reach=0.035, slack=0.003):
    """Body faces fully hidden under garments: every vertex lies just behind a garment surface."""
    dg = bpy.context.evaluated_depsgraph_get()
    trees = [BVHTree.FromObject(g, dg) for g in garments]
    hidden = set()
    mw = body.matrix_world
    for v in body.data.vertices:
        co = mw @ v.co
        for t in trees:
            hit = t.find_nearest(co, reach)
            if hit[0] is not None and (co - hit[0]).dot(hit[1]) < slack:
                hidden.add(v.index)
                break
    return {f.index for f in body.data.polygons if all(i in hidden for i in f.vertices)}


def tris(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def build(cid, spec, src_path, out_dir):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    macro = TargetService.get_default_macro_info_dict()
    macro.update(spec["macros"])
    macro["race"] = dict(RACE_N)
    body = HumanService.create_human(macro_detail_dict=macro)
    rig = HumanService.add_builtin_rig(body, "game_engine")

    eyes = add_asset(body, "low-poly", "Eyes")
    brows = add_asset(body, spec["eyebrows"], "Eyebrows")
    hair = add_asset(body, spec["hair"][0], "Hair")
    beard = add_asset(body, spec["beard"][0], "Clothes") if spec.get("beard") else None
    clothes = [(add_asset(body, f, "Clothes"), f, tint) for f, tint in spec["clothes"]]

    # Bake MakeHuman targets and the helper mask into the body.
    bpy.context.view_layer.objects.active = body
    if body.data.shape_keys:
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    for m in list(body.modifiers):
        if m.type == "MASK":
            bpy.ops.object.modifier_apply(modifier=m.name)

    # Materials (names prefixed by kind so the runtime can treat alpha cards and skin).
    body.data.materials.clear()
    body.data.materials.append(bt.texture_material(f"skin_{cid}", (0.8, 0.6, 0.5), f"skins/{spec['skin']}.jpg", 0.62))
    eyes.data.materials.append(bt.texture_material(f"eye_{cid}", (0.3, 0.3, 0.3), f"eyes_materials/{spec['eyes']}_eye.jpg", 0.2))
    brow_tex, _ = mhmat_textures(spec["eyebrows"])
    brows.data.materials.append(alpha_material(f"hair_brow_{cid}", brow_tex, spec["hair"][1]))
    hair_tex, _ = mhmat_textures(spec["hair"][0])
    hair.data.materials.append(alpha_material(f"hair_{cid}", hair_tex, spec["hair"][1]))
    if beard:
        beard_tex, _ = mhmat_textures(spec["beard"][0])
        beard.data.materials.append(alpha_material(f"hair_beard_{cid}", beard_tex, spec["beard"][1]))
    for obj, folder, tint in clothes:
        diff, nrm = mhmat_textures(folder)
        obj.data.materials.append(bt.texture_material(f"cloth_{folder}_{cid}", tint or (0.5, 0.5, 0.5), diff, 0.9,
                                                      normal=nrm, tint=tint))

    # Hide the skin under the clothes (avoids poke-through and saves triangles).
    hidden = covered_faces(body, [o for o, _, _ in clothes])
    bt.keep_faces(body, {f.index for f in body.data.polygons} - hidden)

    # Fit the triangle budget: decimate body and clothes, never the alpha cards or eyes.
    cards = [eyes, brows, hair] + ([beard] if beard else [])
    solid = [body] + [o for o, _, _ in clothes]
    total = sum(tris(o) for o in solid + cards)
    if total > BUDGET:
        ratio = max(0.2, (BUDGET - sum(tris(o) for o in cards)) / sum(tris(o) for o in solid))
        for o in solid:
            bt.decimate(o, ratio)

    meshes = solid + cards
    for o in meshes:
        o.parent = rig
        for p in o.data.polygons:
            p.use_smooth = True

    # Animation: retarget the UAL clips, keep only what villagers use.
    for pb in rig.pose.bones:
        pb.rotation_mode = "QUATERNION"
    bpy.ops.import_scene.gltf(filepath=src_path)
    src = next(o for o in bpy.data.objects if o.type == "ARMATURE" and o != rig)
    bt.retarget(src, rig)
    for tr in list(rig.animation_data.nla_tracks):
        if tr.name not in KEEP_CLIPS:
            rig.animation_data.nla_tracks.remove(tr)
    keep = [rig, *meshes]
    for o in list(bpy.data.objects):
        if o not in keep:
            bpy.data.objects.remove(o, do_unlink=True)
    rig.name = f"Rig_{cid}"
    body.name = f"Body_{cid}"
    bpy.ops.object.select_all(action="DESELECT")
    for o in keep:
        o.select_set(True)
    out = os.path.join(out_dir, f"npc_{cid}.glb")
    print("NPC_TRIS", cid, sum(tris(o) for o in meshes), {o.name: tris(o) for o in meshes})
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_apply=True,
                              export_animation_mode="NLA_TRACKS", export_force_sampling=True,
                              export_vertex_color="NONE", export_yup=True)
    print("NPC_OK", out)


def main():
    args = sys.argv[sys.argv.index("--") + 1:]
    src, out_dir, ids = args[0], args[1], args[2:] or list(CHARACTERS)
    for cid in ids:
        build(cid, CHARACTERS[cid], os.path.abspath(src), os.path.abspath(out_dir))


if __name__ == "__main__":
    main()
