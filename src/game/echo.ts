import { Group, Vector3 } from 'three'
import type { GameFacts } from '../content/facts'
import { echoSites, strainTuning, type EchoSite } from '../content/resonance'
import type { Input } from '../engine/input'
import type { Facts } from './facts'
import { Mannequin } from './mannequin'
import type { PlayerSystem } from './player'
import type { Game, System, Zone } from './runtime'

type F = Facts<GameFacts>

/** Strain bookkeeping (systems §13). Pure; render-only consumers read `value`. */
export class Strain {
  value = 0
  locked = false

  add(amount: number): void {
    this.value = Math.min(100, this.value + amount)
    if (this.value >= 100) this.locked = true
  }

  decay(dt: number, t = strainTuning): void {
    this.value = Math.max(0, this.value - t.decayPerSecond * dt)
    if (this.locked && this.value < t.lockUntil) this.locked = false
  }
}

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
/** Compass word for a direction on the XZ plane (north = -Z). */
export function compass(dx: number, dz: number): string {
  const a = Math.atan2(dx, -dz) // 0 = north, clockwise
  return COMPASS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8]!
}

const DOWN = new Vector3(0, -1, 0)
const _v = new Vector3()

/**
 * Echo (hold Q, granted by the relic): at an Echo site, a frozen tableau of
 * translucent figures and a clue; elsewhere, a faint pull toward the nearest site.
 * Strain effects are render/UI only: this system never removes information.
 */
export class EchoSystem implements System {
  readonly name = 'echo'
  readonly strain = new Strain()
  private held = 0
  private zone: Zone | null = null
  private tableau: { root: Group; until: number } | null = null
  private time = 0
  private stumbleUntil = 0

  /** An echo tableau is showing (audio cue). */
  get showing(): boolean {
    return this.tableau !== null
  }

  constructor(
    private readonly game: Game,
    private readonly input: Input,
    private readonly player: PlayerSystem,
    private readonly facts: F,
    /** Render-only strain output (0..100), e.g. vignette and audio muffle. */
    private readonly onStrain: (value: number) => void,
  ) {}

  enterZone(zone: Zone): void {
    this.zone = zone
    this.tableau = null
  }

  exitZone(): void {
    this.zone = null
    this.tableau = null
  }

  update(dt: number): void {
    this.time += dt
    this.strain.decay(dt)
    if (this.stumbleUntil && this.time > this.stumbleUntil) {
      this.stumbleUntil = 0
      this.player.frozen = false
    }
    if (this.tableau && this.time > this.tableau.until) {
      this.tableau.root.removeFromParent()
      this.tableau = null
    }
    const c = this.player.controller
    const holding = this.input.down('echo') && !this.player.frozen && c?.grounded
    this.held = holding ? this.held + dt : 0
    if (this.held >= strainTuning.holdSeconds) {
      this.held = -Infinity // once per hold
      this.use()
    }
  }

  render(): void {
    this.onStrain(this.strain.value)
  }

  private use(): void {
    if (!this.facts.get('echo.granted')) {
      this.game.notify('Nothing happens.')
      return
    }
    if (this.strain.locked) {
      this.game.notify('Your head is ringing. Not yet.')
      return
    }
    const c = this.player.controller!
    const sites = Object.values(echoSites).filter((s) => s.zone === this.zone?.id)
    const flat = (s: EchoSite) => Math.hypot(s.at[0] - c.position.x, s.at[2] - c.position.z)
    const here = sites.find((s) => flat(s) <= s.radius)
    if (here) {
      this.strain.add(strainTuning.perUse)
      this.showTableau(here)
      this.facts.set(`clue.${here.clue}`, true, 'echo')
    } else {
      this.strain.add(strainTuning.pullUse)
      const nearest = sites.sort((a, b) => flat(a) - flat(b))[0]
      this.game.notify(nearest ? `A faint pull, to the ${compass(nearest.at[0] - c.position.x, nearest.at[2] - c.position.z)}.` : 'Nothing answers here.')
    }
    if (this.strain.locked) {
      this.player.frozen = true // stumble to the knees briefly
      this.stumbleUntil = this.time + 1.6
      this.game.notify('The echoes are too loud. You sink to your knees.')
    }
  }

  private showTableau(site: EchoSite): void {
    this.tableau?.root.removeFromParent()
    const root = new Group()
    root.name = 'echo_tableau'
    for (const [dx, dz, facing] of site.figures) {
      const m = new Mannequin({ skin: 0xbfd4e6, cloth: 0x8fa9c4 })
      m.setOpacity(0.32)
      const x = site.at[0] + dx
      const z = site.at[2] + dz
      const hit = this.zone!.collision.raycast(_v.set(x, site.at[1] + 2, z), DOWN, 6)
      m.root.position.set(x, hit ? site.at[1] + 2 - hit.distance : site.at[1], z)
      m.root.rotation.y = facing
      m.update(0, 1, 2, 0) // frozen pose
      root.add(m.root)
      this.zone!.disposer.track(() => m.dispose())
    }
    this.zone!.root.add(root)
    this.zone!.disposer.trackObject(root)
    this.tableau = { root, until: this.time + 9 }
  }
}
