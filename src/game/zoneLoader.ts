import {
  Box3,
  BufferGeometry,
  Material,
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  MeshBasicMaterial,
  Object3D,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector3,
 Sphere } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { facts } from '../content/facts'
import { zones, type ZoneDef, type ZoneId } from '../content/zones'
import type { AssetCache } from '../engine/assets'
import { CollisionWorld, markCollision } from '../engine/collision'
import { formatIssue, nodesFromGltf, PREFIXES, validateLevel, type LevelIssue } from '../engine/level'
import { SUN } from './sun'
import { surfaceMaterial } from './surfaces'
import type { CameraVolume, InteractableAnchor, LightAnchor, SpawnPoint, Trigger, ZoneBuilder } from './runtime'

/**
 * Builds a zone from its Blender GLB (architecture §4.3): validate, then bind
 * hooks. COL_ → hidden collision world, SPAWN_ → spawn points, CAM_ meshes →
 * camera volumes. Broken hooks are disabled and marked red (§4.4); the zone
 * still loads so you can walk around it.
 */
export function zoneBuilder(
  id: ZoneId,
  cache: Pick<AssetCache, 'acquire' | 'release'>,
  onIssues: (issues: LevelIssue[]) => void,
  def: ZoneDef = zones[id],
): ZoneBuilder {
  return async (disposer) => {
    const url = `${import.meta.env.BASE_URL}${def.file}`
    const gltf = await cache.acquire(url)
    disposer.track(() => cache.release(url))

    const nodes = nodesFromGltf(gltf.parser.json)
    const { issues } = validateLevel(id, nodes, { interactables: def.interactables, facts: Object.keys(facts), zones: Object.keys(zones) })
    onIssues(issues)
    for (const i of issues) (i.severity === 'error' ? console.error : console.warn)(`[level] ${formatIssue(i)}`)
    const broken = new Set(issues.filter((i) => i.severity === 'error').map((i) => i.object))

    // GLTFLoader sanitises names; map objects back to their exported Blender names.
    const nameOf = (o: Object3D) => {
      const index = gltf.parser.associations.get(o)?.nodes
      return index === undefined ? undefined : nodes[index]?.name
    }

    const root = new Group()
    root.name = `zone_${id}`
    const collisionRoot = new Group()
    const spawns = new Map<string, SpawnPoint>()
    const cameraVolumes: CameraVolume[] = []
    const lights: LightAnchor[] = []
    const triggers: Trigger[] = []
    const interactables: InteractableAnchor[] = []
    const rakeLayers: Mesh[] = []
    const lightmapped = new Map<string, Mesh[]>()
    const markerGeo = new SphereGeometry(0.25, 12, 8)
    const markerMat = new MeshBasicMaterial({ color: 0xff2a2a })
    disposer.track(markerGeo)
    disposer.track(markerMat)

    gltf.scene.updateMatrixWorld(true)
    const objects: Object3D[] = []
    gltf.scene.traverse((o) => objects.push(o))
    for (const o of objects) {
      const name = nameOf(o)
      if (!name) continue
      const prefix = name.split(/[_\-.]/)[0]!.toUpperCase()
      const looksLikeHook = (PREFIXES as readonly string[]).some((p) => prefix.startsWith(p))
      if (broken.has(name) && looksLikeHook) {
        o.visible = false
        const marker = new Mesh(markerGeo, markerMat)
        o.getWorldPosition(marker.position)
        marker.name = `broken:${name}`
        root.add(marker)
        continue
      }
      if ((o as Mesh).isMesh && o.userData.RAKE !== undefined) {
        // Raking-light detail: hidden until the raised lantern reveals it (lantern.ts).
        const mesh = o as Mesh
        const material = (mesh.material as MeshStandardMaterial).clone()
        Object.assign(material, { transparent: true, opacity: 0, depthWrite: false })
        disposer.track(material)
        mesh.material = material
        mesh.userData.noMerge = true
        rakeLayers.push(mesh)
        continue
      }
      if (name.startsWith('COL_')) {
        collisionRoot.attach(o) // keeps the world transform
        o.visible = false
      } else if (name.startsWith('SPAWN_')) {
        spawns.set(name.slice(6), { position: o.getWorldPosition(new Vector3()), facing: Number(o.userData.facing ?? 0) })
      } else if (name.startsWith('CAM_') && (o as Mesh).isMesh) {
        cameraVolumes.push({ id: name.slice(4), box: new Box3().setFromObject(o), profile: String(o.userData.profile) })
        o.removeFromParent()
      } else if (name.startsWith('INT_')) {
        const position = (o as Mesh).isMesh ? new Box3().setFromObject(o).getCenter(new Vector3()) : o.getWorldPosition(new Vector3())
        interactables.push({ id: name.slice(4), position })
      } else if (name.startsWith('LIGHT_')) {
        lights.push({ id: name.slice(6), kind: String(o.userData.kind ?? 'hearth'), position: o.getWorldPosition(new Vector3()) })
        o.removeFromParent()
      } else if (name.startsWith('TRIG_') && (o as Mesh).isMesh) {
        const { zone, spawn, ambience } = o.userData as { zone?: unknown; spawn?: unknown; ambience?: unknown }
        const str = (v: unknown) => (v === undefined ? undefined : String(v))
        triggers.push({ id: name.slice(5), box: new Box3().setFromObject(o), zone: str(zone), spawn: str(spawn), ambience: str(ambience) })
        o.removeFromParent()
      } else if ((o as Mesh).isMesh) {
        o.castShadow = true
        o.receiveShadow = true
        const lm = o.userData.LIGHTMAP
        if (typeof lm === 'string') lightmapped.set(lm, [...(lightmapped.get(lm) ?? []), o as Mesh])
      }
    }
    await applyLightmaps(lightmapped, disposer)
    // Realistic surfaces by material name (surfaces.ts), shared per source material so merging still groups them.
    const surfaced = new Map<Material, Material | null>()
    gltf.scene.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh || Array.isArray(mesh.material)) return
      const src = mesh.material
      if (!surfaced.has(src)) {
        const rep = (src as MeshStandardMaterial).isMeshStandardMaterial ? surfaceMaterial(src as MeshStandardMaterial) : null
        if (rep) disposer.track(rep)
        surfaced.set(src, rep)
      }
      const rep = surfaced.get(src)
      if (rep) mesh.material = rep
    })
    root.add(gltf.scene)
    root.add(mergeStatic(gltf.scene, disposer))
    markCollision(collisionRoot)
    const collision = new CollisionWorld(collisionRoot)

    // Environment (per zone, from the catalogue; lights stay in code, not Blender).
    const interior = def.environment.interior === true
    const hemi = new HemisphereLight(0xc9d8e8, 0x5a5040, interior ? 1.6 : 1.1)
    root.add(hemi)
    // Shadow box follows the traveller (SunSystem, sun.ts).
    const sun = new DirectionalLight(0xfff1dc, 2.2)
    sun.castShadow = true
    sun.shadow.mapSize.set(SUN.mapSize, SUN.mapSize)
    const e = SUN.extent
    Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: SUN.distance * 2 })
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.bias = -0.0004
    if (!interior) {
      root.add(sun, sun.target)
      disposer.track(() => sun.shadow.dispose())
    }

    const spawn = spawns.get('default') ?? { position: new Vector3(0, 1, 0), facing: 0 }
    return {
      id,
      root,
      collision,
      spawn: spawn.position,
      spawnFacing: spawn.facing,
      spawns,
      cameraVolumes,
      lights,
      triggers,
      interactables,
      rakeLayers,
      sun: interior ? undefined : sun,
      fog: new Fog(def.environment.background, ...def.environment.fog),
      background: new Color(def.environment.background),
    }
  }
}

/** Static meshes merge within square cells this size (m), so frustum culling still works. */
export const MERGE_CELL = 48

/** Merge-cell key for a world-space bounding sphere; meshes larger than a cell get their own bucket. */
export function mergeCell(cx: number, cz: number, radius: number, cell = MERGE_CELL): string {
  return radius > cell ? 'big' : `${Math.floor(cx / cell)},${Math.floor(cz / cell)}`
}

const _sphere = new Sphere()

/**
 * Merges the remaining static render meshes per material, vertex layout and
 * spatial cell (architecture §17: tens of draw calls, not hundreds; cells keep
 * culling, so a forest that is behind the camera or outside the shadow box costs
 * nothing). Transforms are baked in; originals are removed (their GPU data stays
 * owned by the asset cache).
 */
function mergeStatic(scene: Object3D, disposer: { track(g: BufferGeometry): unknown }): Group {
  const groups = new Map<string, { material: Material; parts: BufferGeometry[]; sources: Mesh[] }>()
  scene.updateMatrixWorld(true)
  scene.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh || !mesh.visible || mesh.userData.noMerge || Array.isArray(mesh.material) || (o as { isSkinnedMesh?: boolean }).isSkinnedMesh) return
    const g = mesh.geometry
    if (!g.boundingSphere) g.computeBoundingSphere()
    _sphere.copy(g.boundingSphere!).applyMatrix4(mesh.matrixWorld)
    const cell = mergeCell(_sphere.center.x, _sphere.center.z, _sphere.radius)
    const key = `${mesh.material.uuid}|${Object.keys(g.attributes).sort().join(',')}|${g.index ? 'i' : 'n'}|${cell}`
    let group = groups.get(key)
    if (!group) groups.set(key, (group = { material: mesh.material, parts: [], sources: [] }))
    group.parts.push(g.clone().applyMatrix4(mesh.matrixWorld))
    group.sources.push(mesh)
  })
  const merged = new Group()
  merged.name = 'Static'
  for (const { material, parts, sources } of groups.values()) {
    const geometry = parts.length > 1 ? mergeGeometries(parts, false) : parts[0]!
    for (const p of parts) if (p !== geometry) p.dispose()
    if (!geometry) continue // incompatible attributes: keep the originals
    disposer.track(geometry)
    const mesh = new Mesh(geometry, material)
    mesh.castShadow = true
    mesh.receiveShadow = true
    merged.add(mesh)
    for (const s of sources) s.removeFromParent()
  }
  return merged
}

/** Baked lighting strength on top of the live sky and sun (tools/bake_lightmap.py). */
export const LIGHTMAP_INTENSITY = 1.0

/**
 * Applies baked lightmaps (assets/lightmaps/<name>.png) to meshes tagged LIGHTMAP=<name>,
 * on UV channel 1, via per-material clones (so untagged meshes sharing a material are
 * unaffected and merging keeps them apart). A missing file only logs a warning.
 */
async function applyLightmaps(groups: Map<string, Mesh[]>, disposer: { track<T extends { dispose(): void }>(t: T): T }): Promise<void> {
  for (const [name, meshes] of groups) {
    let texture: Texture
    try {
      texture = await new TextureLoader().loadAsync(`${import.meta.env.BASE_URL}assets/lightmaps/${name}.png`)
    } catch {
      console.warn(`[zone] lightmap "${name}" could not be loaded; those meshes stay live-lit only`)
      continue
    }
    Object.assign(texture, { flipY: false, colorSpace: SRGBColorSpace, channel: 1 })
    disposer.track(texture)
    const clones = new Map<Material, Material>()
    for (const mesh of meshes) {
      const source = mesh.material as MeshStandardMaterial
      let clone = clones.get(source) as MeshStandardMaterial | undefined
      if (!clone) {
        clone = Object.assign(source.clone(), { lightMap: texture, lightMapIntensity: LIGHTMAP_INTENSITY })
        disposer.track(clone)
        clones.set(source, clone)
      }
      mesh.material = clone
    }
  }
}
