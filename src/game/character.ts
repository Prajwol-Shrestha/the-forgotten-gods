import { AnimationAction, AnimationMixer, Group, Material, Mesh, MeshStandardMaterial, Object3D } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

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
 * Clip name → natural ground speed (m/s), measured from foot motion in Blender
 * (see docs/TECH_TEST_RESULTS.md). Playback rate = speed / natural speed.
 */
const CLIPS = {
  idle: { name: 'Idle_Loop', natural: 0 },
  walk: { name: 'Walk_Loop', natural: 1.22 },
  jog: { name: 'Jog_Fwd_Loop', natural: 3.2 },
  sprint: { name: 'Sprint_Loop', natural: 4.05 },
} as const
type ClipKey = keyof typeof CLIPS

/** Recolour the source's orange/purple to muted traveller tones. */
const PALETTE: Record<string, number> = { M_Main: 0x7a6f5e, M_Joints: 0x4b4540 }

/** Loads the traveller GLB (Quaternius UAL mannequin, CC0; trimmed by tools/trim_character.py). */
export async function loadTraveller(url: string): Promise<Figure> {
  const gltf = await new GLTFLoader().loadAsync(url)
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
        const color = PALETTE[m.name]
        if (m instanceof MeshStandardMaterial) {
          if (color !== undefined) m.color.setHex(color)
          m.roughness = 0.85
          m.metalness = 0
        }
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
