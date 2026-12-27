import { AnimationAction, AnimationMixer, Group, Material, Mesh, MeshStandardMaterial, Object3D, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector2 } from 'three'
import { createGltfLoader } from '../engine/assets'

/** What the player system needs from any traveller figure. */
export interface Figure {
  readonly root: Object3D
  /** Blend animation by ground speed (m/s). */
  update(speed: number, walkSpeed: number, runSpeed: number, dt: number): void
  /** 1 = opaque; lower when the camera is pressed close. */
  setOpacity(opacity: number): void
  dispose(): void
}

/** Toggles transparency only when needed (it forces a shader recompile). */
export function fadeMaterials(materials: Material[], opacity: number): void {
  const fading = opacity < 0.99
  for (const m of materials) {
    if (m.transparent !== fading) {
      m.transparent = fading
      m.depthWrite = !fading
      m.needsUpdate = true
    }
    m.opacity = opacity
  }
}

/**
 * Clip name → natural ground speed (m/s), measured from foot motion in Blender on the
 * UAL mannequin (see docs/TECH_TEST_RESULTS.md), scaled by the retargeted traveller's
 * leg length (0.866 / 0.932 m at the hip joint). Playback rate = speed / natural speed.
 */
const LEG = 0.929
const CLIPS = {
  idle: { name: 'Idle_Loop', natural: 0 },
  walk: { name: 'Walk_Loop', natural: 1.22 * LEG },
  jog: { name: 'Jog_Fwd_Loop', natural: 3.2 * LEG },
  sprint: { name: 'Sprint_Loop', natural: 4.05 * LEG },
} as const
type ClipKey = keyof typeof CLIPS

/**
 * Traveller garments (tools/build_traveller.py): material name -> CC0 fabric set in
 * public/assets/textures (UV-mapped; repeat is in body-UV units), tint, roughness.
 * Wool and linen colour maps are greyscale (hue comes from the tint).
 * Skin and eyes are plain: the protagonist's appearance is still open (D-05).
 */
const GARMENTS: Record<string, { folder?: string; repeat?: number; tint: number; roughness: number; normal?: number }> = {
  cloth_wool: { folder: 'cloth_wool', repeat: 7, tint: 0x7a6a58, roughness: 1, normal: 1 },
  cloth_linen: { folder: 'cloth_linen', repeat: 6, tint: 0x7d7262, roughness: 1, normal: 0.7 },
  leather: { folder: 'leather', repeat: 5, tint: 0x8e7462, roughness: 0.8, normal: 0.8 },
  cloth_scarf: { folder: 'cloth_wool', repeat: 9, tint: 0x7a4a36, roughness: 1, normal: 1 },
  cloth_cloak: { folder: 'cloth_wool', repeat: 6, tint: 0x4a4e46, roughness: 1, normal: 1.1 },
  skin: { tint: 0xb8907a, roughness: 0.62 },
  eye: { tint: 0x1a1512, roughness: 0.25 },
  // The old UAL mannequin stand-in, if it is ever loaded again.
  M_Main: { tint: 0x7a6f5e, roughness: 0.85 },
  M_Joints: { tint: 0x4b4540, roughness: 0.85 },
}

const textureLoader = new TextureLoader()
function dressMaterial(m: MeshStandardMaterial): void {
  const spec = GARMENTS[m.name]
  if (!spec) return
  m.color.setHex(spec.tint)
  m.roughness = spec.roughness
  m.metalness = 0
  m.map = m.normalMap = m.roughnessMap = null // the exporter's flat colours stand in until textures arrive
  if (!spec.folder) return
  const base = `${import.meta.env.BASE_URL}assets/textures/${spec.folder}/`
  const tex = (name: string, srgb: boolean) =>
    textureLoader.loadAsync(`${base}${name}.jpg`).then((t) => {
      t.wrapS = t.wrapT = RepeatWrapping
      t.repeat.set(spec.repeat!, spec.repeat!)
      t.flipY = false // glTF UV convention
      t.anisotropy = 4
      if (srgb) t.colorSpace = SRGBColorSpace
      return t
    })
  void Promise.all([tex('color', true), tex('normal', false), tex('rough', false)]).then(([color, normal, rough]) => {
    Object.assign(m, { map: color, normalMap: normal, roughnessMap: rough, normalScale: new Vector2(spec.normal ?? 1, spec.normal ?? 1) })
    m.needsUpdate = true
  }, () => {})
}

/** Loads the traveller GLB (MPFB2 body + UAL clips retargeted, both CC0; tools/build_traveller.py). */
export async function loadTraveller(url: string): Promise<Figure> {
  const gltf = await createGltfLoader().loadAsync(url)
  return new GltfCharacter(gltf.scene, gltf.animations)
}

class GltfCharacter implements Figure {
  readonly root = new Group()
  private readonly mixer: AnimationMixer
  private readonly actions = {} as Record<ClipKey, AnimationAction>
  private readonly materials: Material[] = []
  private opacity = 1

  constructor(model: Object3D, clips: import('three').AnimationClip[]) {
    model.rotation.y = Math.PI // source faces +Z; the game's facing 0 is -Z
    this.root.add(model)
    model.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (m instanceof MeshStandardMaterial && !this.materials.includes(m)) dressMaterial(m)
        if (!this.materials.includes(m)) this.materials.push(m)
      }
    })
    this.mixer = new AnimationMixer(model)
    for (const key of Object.keys(CLIPS) as ClipKey[]) {
      const clip = clips.find((c) => c.name === CLIPS[key].name)
      if (!clip) {
        throw new Error(`traveller.glb: missing clip "${CLIPS[key].name}" (has: ${clips.map((c) => c.name).join(', ')})`)
      }
      const action = this.mixer.clipAction(clip)
      action.play()
      action.setEffectiveWeight(key === 'idle' ? 1 : 0)
      this.actions[key] = action
    }
  }

  update(speed: number, walkSpeed: number, runSpeed: number, dt: number): void {
    // Anchors along speed: idle 0, walk at walkSpeed, jog midway, sprint at runSpeed.
    const anchors: Array<[ClipKey, number]> = [
      ['idle', 0],
      ['walk', walkSpeed],
      ['jog', (walkSpeed + runSpeed) / 2],
      ['sprint', runSpeed],
    ]
    const weights: Record<ClipKey, number> = { idle: 0, walk: 0, jog: 0, sprint: 0 }
    if (speed >= runSpeed) weights.sprint = 1
    for (let i = 0; i < anchors.length - 1; i++) {
      const [a, sa] = anchors[i]!
      const [b, sb] = anchors[i + 1]!
      if (speed >= sa && speed < sb) {
        const f = (speed - sa) / (sb - sa)
        weights[a] = 1 - f
        weights[b] = f
      }
    }
    for (const key of Object.keys(CLIPS) as ClipKey[]) {
      const action = this.actions[key]
      action.setEffectiveWeight(weights[key])
      const natural = CLIPS[key].natural
      if (natural > 0) action.setEffectiveTimeScale(Math.min(1.6, Math.max(0.5, speed / natural)))
    }
    this.mixer.update(dt)
  }

  setOpacity(opacity: number): void {
    if (Math.abs(opacity - this.opacity) < 0.01) return
    this.opacity = opacity
    fadeMaterials(this.materials, opacity)
  }

  dispose(): void {
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.mixer.getRoot())
  }
}
