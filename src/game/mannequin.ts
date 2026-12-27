import {
  AnimationAction,
  AnimationClip,
  AnimationMixer,
  BoxGeometry,
  Euler,
  Group,
  KeyframeTrack,
  Mesh,
  MeshStandardMaterial,
  NumberKeyframeTrack,
  Object3D,
  Quaternion,
  QuaternionKeyframeTrack,
} from 'three'
import { fadeMaterials, type Figure } from './character'

/**
 * Greybox traveller (fallback while the GLB loads, or if it fails): jointed boxes + idle/walk/run clips driven by an
 * AnimationMixer. Stand-in until a real rigged model exists; exercises the
 * same mixer, cross-fade and cleanup paths a GLB character will use.
 */
export class Mannequin implements Figure {
  readonly root = new Group()
  private readonly mixer: AnimationMixer
  private readonly actions: Record<'idle' | 'walk' | 'run', AnimationAction>
  private readonly materials: MeshStandardMaterial[]
  private opacity = 1

  constructor(colors: { skin: number; cloth: number } = { skin: 0xd9cbb0, cloth: 0x5b6b7a }) {
    const skin = new MeshStandardMaterial({ color: colors.skin, roughness: 0.8 })
    const cloth = new MeshStandardMaterial({ color: colors.cloth, roughness: 0.9 })
    this.materials = [skin, cloth]
    const part = (name: string, parent: Object3D, w: number, h: number, d: number, x: number, y: number, z: number, m = cloth) => {
      const joint = new Group()
      joint.name = name
      joint.position.set(x, y, z)
      const mesh = new Mesh(new BoxGeometry(w, h, d), m)
      mesh.position.y = -h / 2
      mesh.castShadow = true
      joint.add(mesh)
      parent.add(joint)
      return joint
    }
    const hips = new Group()
    hips.name = 'hips'
    hips.position.y = 0.95
    this.root.add(hips)
    // Torso and head grow upward from their joints.
    const torso = part('torso', hips, 0.42, 0.6, 0.24, 0, 0, 0)
    torso.children[0]!.position.y = 0.3
    part('head', torso, 0.24, 0.26, 0.26, 0, 0.62, 0, skin).children[0]!.position.y = 0.13
    part('nose', torso, 0.06, 0.05, 0.08, 0, 0.78, -0.15, skin)
    part('armL', torso, 0.12, 0.62, 0.12, -0.28, 0.58, 0)
    part('armR', torso, 0.12, 0.62, 0.12, 0.28, 0.58, 0)
    part('legL', hips, 0.16, 0.92, 0.16, -0.11, 0, 0)
    part('legR', hips, 0.16, 0.92, 0.16, 0.11, 0, 0)

    this.mixer = new AnimationMixer(this.root)
    this.actions = {
      idle: this.mixer.clipAction(cycle('idle', 3.6, { armL: 0.06, armR: -0.05, legL: 0.02, legR: -0.02, torso: 0.07, head: 0.06 }, 0.012)),
      walk: this.mixer.clipAction(cycle('walk', 1.0, { armL: 0.45, armR: -0.45, legL: -0.5, legR: 0.5, torso: 0.04 }, 0.03)),
      run: this.mixer.clipAction(cycle('run', 0.62, { armL: 0.9, armR: -0.9, legL: -0.9, legR: 0.9, torso: 0.18 }, 0.07)),
    }
    for (const a of Object.values(this.actions)) {
      a.play()
      a.setEffectiveWeight(0)
    }
    this.actions.idle.setEffectiveWeight(1)
  }

  /**
   * Blend by ground speed: idle → walk at walkSpeed → run at runSpeed. Walk/run
   * playback rate follows speed so feet roughly match ground travel.
   */
  update(speed: number, walkSpeed: number, runSpeed: number, dt: number): void {
    const w = Math.min(1, speed / walkSpeed)
    const r = Math.max(0, Math.min(1, (speed - walkSpeed) / (runSpeed - walkSpeed)))
    this.actions.idle.setEffectiveWeight(1 - w)
    this.actions.walk.setEffectiveWeight(w * (1 - r))
    this.actions.run.setEffectiveWeight(w * r)
    const rate = speed < walkSpeed ? Math.max(0.4, speed / walkSpeed) : 1 + 0.4 * r
    this.actions.walk.setEffectiveTimeScale(rate)
    this.actions.run.setEffectiveTimeScale(rate / 1.4)
    this.mixer.update(dt)
  }

  /** Emissive tint (enemy telegraphs). */
  setGlow(color: number, intensity: number): void {
    for (const mat of this.materials) {
      mat.emissive.setHex(color)
      mat.emissiveIntensity = intensity
    }
  }

  setOpacity(o: number): void {
    if (Math.abs(o - this.opacity) < 0.01) return
    this.opacity = o
    fadeMaterials(this.materials, o)
  }

  dispose(): void {
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.root)
  }
}

/** A looping clip: limbs swing sinusoidally around X; hips bob twice per cycle. */
function cycle(name: string, period: number, swing: Record<string, number>, bob: number): AnimationClip {
  const N = 16
  const times = Array.from({ length: N + 1 }, (_, i) => (i / N) * period)
  const q = new Quaternion()
  const e = new Euler()
  const tracks: KeyframeTrack[] = Object.entries(swing).map(([joint, amp]) => {
    const values: number[] = []
    for (const t of times) {
      const s = Math.sin((t / period) * Math.PI * 2)
      e.set(joint === 'torso' ? -Math.abs(amp) * 0.5 - amp * 0.2 * s : amp * s, 0, 0)
      values.push(...q.setFromEuler(e).toArray())
    }
    return new QuaternionKeyframeTrack(`${joint}.quaternion`, times, values)
  })
  const bobValues = times.map((t) => 0.95 + bob * Math.cos((t / period) * Math.PI * 4))
  tracks.push(new NumberKeyframeTrack('hips.position[y]', times, bobValues))
  return new AnimationClip(name, period, tracks)
}
