import { Vector3, type PerspectiveCamera } from 'three'
import { interactables, type InteractableDef } from '../content/interactables'
import type { facts as factRegistry } from '../content/facts'
import type { Input } from '../engine/input'
import type { CollisionWorld } from '../engine/collision'
import type { CameraRig } from './camera'
import type { Facts } from './facts'
import type { PlayerSystem } from './player'
import type { Game, InteractableAnchor, System, Zone } from './runtime'

export const interactionTuning = {
  /** Candidates within this distance of the traveller's chest (architecture §7). */
  radius: 3,
  /** Objects further than this from camera forward are ignored (degrees). */
  maxAngleDeg: 65,
  /** Score = angleWeight·cos(angle) − distance/radius: angle dominates. */
  angleWeight: 2,
  /** Re-score every N simulation steps (60 Hz / 4 = 15 Hz). */
  everySteps: 4,
}

export interface Candidate {
  id: string
  position: Vector3
}

const _to = new Vector3()

/**
 * Picks the interactable the traveller most plausibly means: near, roughly in
 * front of the camera, and not behind a wall. Pure apart from `visible`.
 */
export function pickFocus(
  chest: Vector3,
  forward: Vector3,
  candidates: readonly Candidate[],
  visible: (from: Vector3, to: Vector3, distance: number) => boolean,
  t = interactionTuning,
): string | null {
  const minCos = Math.cos((t.maxAngleDeg * Math.PI) / 180)
  let best: string | null = null
  let bestScore = -Infinity
  for (const c of candidates) {
    _to.subVectors(c.position, chest)
    const distance = _to.length()
    if (distance > t.radius) continue
    // Flattened angle, so objects at foot or head height aren't penalised.
    const flat = Math.hypot(_to.x, _to.z)
    const cos = flat < 1e-3 ? 1 : (_to.x * forward.x + _to.z * forward.z) / (flat * Math.hypot(forward.x, forward.z) || 1)
    if (cos < minCos) continue
    const score = t.angleWeight * cos - distance / t.radius
    if (score > bestScore && visible(chest, c.position, distance)) {
      best = c.id
      bestScore = score
    }
  }
  return best
}

const VERB: Record<InteractableDef['kind'], string> = { inspect: 'Inspect', read: 'Read' }
const _chest = new Vector3()
const _forward = new Vector3()
const _dir = new Vector3()

/**
 * Focus, prompt, and the inspect/read handlers (architecture §7). Inspect orbits the
 * camera around the object; read opens the document panel. Interact closes either.
 */
export class InteractionSystem implements System {
  readonly name = 'interaction'
  private anchors: InteractableAnchor[] = []
  private collision: CollisionWorld | null = null
  private focus: string | null = null
  private open: string | null = null
  private tick = 0

  constructor(
    private readonly game: Game,
    private readonly input: Input,
    private readonly camera: PerspectiveCamera,
    private readonly player: PlayerSystem,
    private readonly rig: CameraRig,
    private readonly facts: Facts<typeof factRegistry>,
    /** Dynamic talk targets (NPCs). */
    private readonly talk?: { candidates(): Candidate[]; role(id: string): string; talk(id: string): void },
    /** Puzzles and ending actions (InteractableDef.use). */
    private readonly onUse?: (use: NonNullable<InteractableDef['use']>) => void,
  ) {}

  enterZone(zone: Zone): void {
    // Anchors without content were already reported by the validator; ignore them here.
    this.anchors = zone.interactables.filter((a) => a.id in interactables)
    this.collision = zone.collision
    this.close()
  }

  exitZone(): void {
    this.close()
    this.anchors = []
    this.collision = null
  }

  update(): void {
    const c = this.player.controller
    if (!c) return
    if (this.open) {
      if (this.input.consumePress('interact')) this.close()
      return
    }
    if (this.player.frozen) return // another system (dialogue) owns the traveller
    if (++this.tick % interactionTuning.everySteps === 0) {
      const candidates: Candidate[] = this.anchors.filter((a) => {
        const when = (interactables as Record<string, InteractableDef>)[a.id]!.when
        return !when || this.facts.evaluate(when)
      })
      if (this.talk) candidates.push(...this.talk.candidates())
      _chest.copy(c.position).setY(c.position.y + 1.1)
      this.camera.getWorldDirection(_forward)
      const next = pickFocus(_chest, _forward, candidates, (from, to, distance) => {
        const hit = this.collision?.raycast(from, _dir.subVectors(to, from).normalize(), distance)
        // The object's own collider sits in front of its anchor: up to 0.6 m for thick ones (standing stones).
        return !hit || hit.distance > distance - 0.6
      })
      if (next !== this.focus) {
        this.focus = next
        const key = this.keyName()
        if (next?.startsWith('npc:')) this.game.setInteraction({ prompt: { verb: 'Talk to', label: this.talk!.role(next).replace(/^The /, 'the '), key } })
        else {
          const def = next ? (interactables as Record<string, InteractableDef>)[next]! : null
          const using = def && this.usable(def)
          this.game.setInteraction({ prompt: def ? { verb: using ? def.useVerb ?? 'Use' : VERB[def.kind], label: def.label, key } : null })
        }
      }
    }
    if (this.focus && this.input.consumePress('interact')) this.openFocused()
  }

  private openFocused(): void {
    const id = this.focus!
    if (id.startsWith('npc:')) {
      this.focus = null
      this.game.setInteraction({ prompt: null })
      this.talk!.talk(id)
      return
    }
    const def = (interactables as Record<string, InteractableDef>)[id]!
    if (def.clue) this.facts.set(`clue.${def.clue}`, true, `interact:${id}`)
    if (this.usable(def)) {
      this.focus = null
      this.game.setInteraction({ prompt: null })
      this.onUse!(def.use!)
      return
    }
    this.open = id
    this.player.frozen = true
    if (def.kind === 'inspect') this.rig.inspect(this.anchors.find((a) => a.id === id)!.position)
    this.game.setInteraction({ prompt: null, panel: { kind: def.kind, title: def.title, text: def.text } })
  }

  private close(): void {
    if (this.open) this.rig.inspect(null)
    this.open = null
    this.focus = null
    this.player.frozen = false
    this.game.setInteraction({ prompt: null, panel: null })
  }

  private usable(def: InteractableDef): boolean {
    return !!def.use && !!this.onUse && (!def.useWhen || this.facts.evaluate(def.useWhen))
  }

  private keyName(): string {
    const code = this.input.bindings.interact[0] ?? '?'
    return code.replace(/^Key/, '')
  }
}
