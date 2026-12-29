import { Color, DoubleSide, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader, type Material, type Texture } from 'three'

/**
 * Realistic surfaces for greybox materials (environment pass): CC0 PBR sets from
 * Poly Haven (public/assets/textures/*, see CREDITS.md there), applied by material
 * name with world-space triplanar mapping, so blockout meshes need no UVs.
 */
export const TEXTURE_SETS = ['snow_02', 'rock_face', 'castle_wall_slates', 'weathered_planks', 'pine_bark', 'roof_slates_02'] as const
type SetId = (typeof TEXTURE_SETS)[number]

/** Material name → texture set, tile size (m), tint, normal strength. */
export const SURFACES: Record<string, { set: SetId; tile: number; tint: number; normal?: number; vertexColors?: boolean }> = {
  snow: { set: 'snow_02', tile: 3, tint: 0xf4f6f8 },
  /** Ground with painted paths: vertex colour darkens trodden snow (build_village trodden()). */
  terrain: { set: 'snow_02', tile: 3, tint: 0xf4f6f8, vertexColors: true },
  ground: { set: 'snow_02', tile: 3, tint: 0xe8ecef },
  road: { set: 'snow_02', tile: 2.5, tint: 0xa9a297, normal: 1.4 },
  stone: { set: 'rock_face', tile: 2, tint: 0xc9c4bb },
  mortar: { set: 'rock_face', tile: 1.3, tint: 0x8b857c, normal: 1.2 },
  marker: { set: 'rock_face', tile: 1.2, tint: 0xb8b3aa },
  pillar: { set: 'castle_wall_slates', tile: 2, tint: 0x9a9690 },
  wall: { set: 'castle_wall_slates', tile: 2, tint: 0xc0b8aa },
  swall: { set: 'castle_wall_slates', tile: 2.2, tint: 0x8f8a83 },
  sfloor: { set: 'rock_face', tile: 2.5, tint: 0x7c7770 },
  sceil: { set: 'castle_wall_slates', tile: 2.5, tint: 0x5f5b57 },
  carved: { set: 'rock_face', tile: 1, tint: 0xb5ae9f },
  timber: { set: 'weathered_planks', tile: 1.6, tint: 0xb9a48c },
  wood: { set: 'weathered_planks', tile: 1.6, tint: 0xc4ab8c },
  roof: { set: 'roof_slates_02', tile: 2, tint: 0x9d958d },
  bark: { set: 'pine_bark', tile: 1, tint: 0xb8a690 },
  logwall: { set: 'pine_bark', tile: 1.4, tint: 0x9c8a74, normal: 0.8 },
  rock: { set: 'rock_face', tile: 1.6, tint: 0xb3aea6, normal: 1.3 },
}

/**
 * Alpha-tested photo foliage (branch cards, D-54 B3). UV-mapped from an atlas; vertex
 * colour carries baked occlusion; normals are authored canopy normals. Hidden until
 * its textures arrive, so cards never flash as solid quads.
 */
export const FOLIAGE = {
  fir_twig: { folder: 'fir_twig', tint: 0xb4c0a8, alphaTest: 0.42 },
} as const

function foliageMaterial(name: keyof typeof FOLIAGE): Material {
  const spec = FOLIAGE[name]
  const m = new MeshStandardMaterial({
    name,
    color: spec.tint,
    roughness: 1,
    metalness: 0,
    side: DoubleSide,
    alphaTest: spec.alphaTest,
    vertexColors: true,
  })
  m.visible = false
  const base = `${import.meta.env.BASE_URL}assets/textures/${spec.folder}/`
  const tex = (file: string, srgb: boolean) =>
    loader.loadAsync(base + file).then((t) => {
      t.anisotropy = 4
      t.flipY = false // atlas UVs are authored glTF-style
      if (srgb) t.colorSpace = SRGBColorSpace
      return t
    })
  void Promise.all([tex('color.jpg', true), tex('alpha.jpg', false), tex('normal.jpg', false), tex('rough.jpg', false)]).then(
    ([color, alpha, normal, rough]) => {
      Object.assign(m, { map: color, alphaMap: alpha, normalMap: normal, roughnessMap: rough, visible: true })
      m.needsUpdate = true
    },
    () => {},
  )
  return m
}

const loader = new TextureLoader()
const cache = new Map<SetId, Promise<{ color: Texture; normal: Texture; rough: Texture }>>()

function loadSet(id: SetId) {
  let p = cache.get(id)
  if (!p) {
    const base = `${import.meta.env.BASE_URL}assets/textures/${id}/`
    const tex = (name: string, srgb: boolean) =>
      loader.loadAsync(`${base}${name}.jpg`).then((t) => {
        t.wrapS = t.wrapT = RepeatWrapping
        t.anisotropy = 4
        if (srgb) t.colorSpace = SRGBColorSpace
        return t
      })
    p = Promise.all([tex('color', true), tex('normal', false), tex('rough', false)]).then(([color, normal, rough]) => ({ color, normal, rough }))
    cache.set(id, p)
  }
  return p
}

const TRIPLANAR = /* glsl */ `
uniform sampler2D tColor; uniform sampler2D tNormal; uniform sampler2D tRough;
uniform float tileSize; uniform float normalStrength;
varying vec3 vTriPos; varying vec3 vTriNormal;
vec3 triWeights(vec3 n) { vec3 b = pow(abs(n), vec3(4.0)); return b / (b.x + b.y + b.z); }
vec4 triSample(sampler2D t, vec3 p, vec3 b) {
  return texture2D(t, p.zy / tileSize) * b.x + texture2D(t, p.xz / tileSize) * b.y + texture2D(t, p.xy / tileSize) * b.z;
}
`

/**
 * A textured replacement for `source` (keeps lightMap and other maps). Textures
 * load asynchronously; until then the material renders with its flat tint.
 */
export function surfaceMaterial(source: MeshStandardMaterial): Material | null {
  if (source.name in FOLIAGE) return foliageMaterial(source.name as keyof typeof FOLIAGE)
  const spec = SURFACES[source.name]
  if (!spec) return null
  const m = source.clone()
  m.color = new Color(spec.tint)
  m.roughness = 1
  m.metalness = 0
  m.vertexColors = spec.vertexColors ?? false
  const uniforms = {
    tColor: { value: null as Texture | null },
    tNormal: { value: null as Texture | null },
    tRough: { value: null as Texture | null },
    tileSize: { value: spec.tile },
    normalStrength: { value: spec.normal ?? 1 },
  }
  void loadSet(spec.set).then((s) => {
    uniforms.tColor.value = s.color
    uniforms.tNormal.value = s.normal
    uniforms.tRough.value = s.rough
    m.defines = { ...m.defines, TRIPLANAR_READY: '' }
    m.needsUpdate = true
  }, () => {}) // missing texture: keep the flat tint
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTriPos; varying vec3 vTriNormal;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvTriPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTriNormal = normalize(mat3(modelMatrix) * objectNormal);')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${TRIPLANAR}`)
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>\n#ifdef TRIPLANAR_READY\nvec3 triB = triWeights(normalize(vTriNormal));\ndiffuseColor.rgb *= triSample(tColor, vTriPos, triB).rgb;\n#endif',
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\n#ifdef TRIPLANAR_READY\nroughnessFactor *= triSample(tRough, vTriPos, triB).g;\n#endif',
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
#ifdef TRIPLANAR_READY
{
  // Whiteout-blended triplanar normal mapping (world space), then to view space.
  vec3 wn = normalize(vTriNormal);
  vec3 tx = texture2D(tNormal, vTriPos.zy / tileSize).xyz * 2.0 - 1.0;
  vec3 ty = texture2D(tNormal, vTriPos.xz / tileSize).xyz * 2.0 - 1.0;
  vec3 tz = texture2D(tNormal, vTriPos.xy / tileSize).xyz * 2.0 - 1.0;
  tx.xy *= normalStrength; ty.xy *= normalStrength; tz.xy *= normalStrength;
  tx = vec3(tx.xy + wn.zy, abs(tx.z) * wn.x);
  ty = vec3(ty.xy + wn.xz, abs(ty.z) * wn.y);
  tz = vec3(tz.xy + wn.xy, abs(tz.z) * wn.z);
  vec3 wsn = normalize(tx.zyx * triB.x + ty.xzy * triB.y + tz.xyz * triB.z);
  normal = normalize((viewMatrix * vec4(wsn, 0.0)).xyz);
}
#endif`,
      )
  }
  m.customProgramCacheKey = () => `triplanar-${spec.set}`
  return m
}
