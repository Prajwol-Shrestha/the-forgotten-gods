import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import type { GameFacts } from '../content/facts'
import type { Input } from '../engine/input'
import type { AudioEngine } from '../engine/audio'
import { CharacterController, movementTuning } from './controller'
import type { Facts } from './facts'
import { Mannequin } from './mannequin'
import type { PlayerSystem } from './player'
import type { Game, System, Zone } from './runtime'
import { DIFFICULTY, type Settings } from './settings'

/** Combat tuning (systems §11). Light 2-hit combo, heavy, dodge with i-frames, stamina, hit-stop. */
export const combatTuning = {
  health: 100,
  stamina: 100,
  staminaRegen: 30,
  regenDelay: 0.6,
  light: { cost: 12, windup: 0.12, active: 0.12, recover: 0.22, damage: 18, reach: 1.25, radius: 0.85 },
  heavy: { cost: 28, windup: 0.42, active: 0.15, recover: 0.45, damage: 42, reach: 1.4, radius: 1.0 },
  dodge: { cost: 22, duration: 0.38, iFrom: 0.04, iTo: 0.3 },
  comboWindow: 0.35,
  hitStop: 0.07,
  /** Hearing radius by what the traveller does (eyeless enemies, systems §12). */
  hearing: { still: 0, walk: 3.5, run: 13, fight: 11 },
  enemy: { health: 60, speed: 1.9, reach: 1.7, damage: 20, recover: 1.1, lunge: 0.22, giveUp: 22 },
}

type Phase = 'idle' | 'windup' | 'active' | 'recover' | 'dodge'
type Attack = 'light' | 'heavy'

/** Traveller combat state (pure timing logic; unit-tested). */
export class Fighter {
  health = combatTuning.health
  stamina = combatTuning.stamina
  phase: Phase = 'idle'
  attack: Attack = 'light'
  combo = 0
  private t = 0
  private sinceSpend = 99
  private comboT = 99
  /** Set for one step when an attack's active window opens. */
  struck = false

  get invulnerable(): boolean {
    const d = combatTuning.dodge
    return this.phase === 'dodge' && this.t >= d.iFrom && this.t <= d.iTo
  }

  get busy(): boolean {
    return this.phase !== 'idle'
  }

  tryAttack(kind: Attack): boolean {
    const spec = combatTuning[kind]
    if (this.busy || this.stamina < spec.cost) return false
    this.combo = kind === 'light' && this.comboT < combatTuning.comboWindow && this.combo === 1 ? 2 : 1
    this.spend(spec.cost)
    this.attack = kind
    this.phase = 'windup'
    this.t = 0
    return true
  }

  tryDodge(): boolean {
    if ((this.busy && this.phase !== 'recover') || this.stamina < combatTuning.dodge.cost) return false
    this.spend(combatTuning.dodge.cost)
    this.phase = 'dodge'
    this.t = 0
    return true
  }

  /** Returns damage actually taken (0 while dodging). */
  hurt(amount: number): number {
    if (this.invulnerable) return 0
    this.health = Math.max(0, this.health - amount)
    return amount
  }

  step(dt: number): void {
    this.struck = false
    this.t += dt
    this.sinceSpend += dt
    this.comboT += dt
    if (this.sinceSpend > combatTuning.regenDelay) this.stamina = Math.min(combatTuning.stamina, this.stamina + combatTuning.staminaRegen * dt)
    const spec = combatTuning[this.attack]
    if (this.phase === 'windup' && this.t >= spec.windup) this.next('active', () => (this.struck = true))
    else if (this.phase === 'active' && this.t >= spec.active) this.next('recover')
    else if (this.phase === 'recover' && this.t >= spec.recover) {
      this.next('idle')
      this.comboT = 0
    } else if (this.phase === 'dodge' && this.t >= combatTuning.dodge.duration) this.next('idle')
  }

  reset(): void {
    this.health = combatTuning.health
    this.stamina = combatTuning.stamina
    this.phase = 'idle'
    this.combo = 0
  }

  private next(phase: Phase, then?: () => void): void {
    this.phase = phase
    this.t = 0
    then?.()
  }

  private spend(n: number): void {
    this.stamina -= n
    this.sinceSpend = 0
  }
}

export type EnemyState = 'idle' | 'alert' | 'approach' | 'telegraph' | 'attack' | 'recover' | 'dead'

/** Hearing radius for the traveller's current speed and action. */
export function hearingRadius(speed: number, fighting: boolean, t = combatTuning): number {
  if (fighting) return t.hearing.fight
  if (speed < 0.2) return t.hearing.still
  return speed > movementTuning.walkSpeed + 0.4 ? t.hearing.run : t.hearing.walk
}

interface Enemy {
  root: Group
  figure: Mannequin
  body: CharacterController
  home: Vector3
  state: EnemyState
  t: number
  health: number
  hit: boolean
}

const _to = new Vector3()
const _fwd = new Vector3()

/** Pale lake-dwellers in the lower chamber (systems §12): Idle → Alert → Approach → Telegraph → Attack → Recover, one attacker at a time. */
export const NEST = { zone: 'sanctuary', at: [[-3, -68.5], [3.2, -70], [0, -72.5]] as [number, number][], respawn: [0, -5.45, -60.5, Math.PI] as const }

/**
 * Traveller combat (light/heavy/dodge, stamina, hit-stop) and the lake-dweller
 * encounter. Falling in a fight is never a game over: the traveller wakes at the
 * chamber's edge and the nest resets.
 * ponytail: greybox visuals (staff swing, posture, shimmer); real animation comes with the art pass.
 */
export class CombatSystem implements System {
  readonly name = 'combat'
  readonly fighter = new Fighter()
  private enemies: Enemy[] = []
  private staff = new Group()
  private hitStop = 0
  private zone: Zone | null = null
  private token: Enemy | null = null
  private danger = 0
  /** True while enemies are active (music tension cue). */
  get inDanger(): boolean {
    return this.danger > 0
  }

  constructor(
    private readonly game: Game,
    private readonly input: Input,
    private readonly player: PlayerSystem,
    private readonly facts: Facts<GameFacts>,
    private readonly settings: Settings,
    private readonly audio: AudioEngine,
  ) {
    const staff = new Mesh(new CylinderGeometry(0.025, 0.03, 1.6, 6), new MeshStandardMaterial({ color: 0x6b5236, roughness: 0.9 }))
    staff.position.set(0, 0.8, 0) // pivot at the hand
    this.staff.add(staff)
    this.staff.position.set(0.32, 1.0, -0.05)
    this.staff.rotation.x = -0.25
    player.visual.add(this.staff)
  }

  enterZone(zone: Zone): void {
    this.zone = zone
    this.fighter.reset()
    if (zone.id !== NEST.zone || this.facts.get('combat.nest_cleared')) return
    for (const [x, z] of NEST.at) {
      const figure = new Mannequin({ skin: 0xd8dde0, cloth: 0xbfc8cc })
      const root = new Group()
      root.add(figure.root)
      root.scale.set(1.15, 0.85, 1.15) // hunched and broad
      figure.root.rotation.x = 0.35
      zone.root.add(root)
      zone.disposer.trackObject(root)
      zone.disposer.track(() => figure.dispose())
      const body = new CharacterController(zone.collision, { ...movementTuning, walkSpeed: combatTuning.enemy.speed, runSpeed: combatTuning.enemy.speed })
      const home = new Vector3(x, -5.45, z)
      body.teleport(home, 0)
      this.enemies.push({ root, figure, body, home, state: 'idle', t: 0, health: combatTuning.enemy.health, hit: false })
    }
  }

  exitZone(): void {
    this.enemies = []
    this.zone = null
    this.token = null
    this.game.setVitals(null)
  }

  update(dt: number): void {
    const c = this.player.controller
    if (!c || !this.zone) return
    if (this.hitStop > 0) {
      this.hitStop -= dt
      return
    }
    const f = this.fighter
    if (!this.player.frozen) {
      if (this.input.consumePress('light') && f.tryAttack('light')) this.audio.play('swing')
      if (this.input.consumePress('heavy') && f.tryAttack('heavy')) this.audio.play('swing.heavy')
      if (this.input.consumePress('dodge') && f.tryDodge()) this.player.dodge(combatTuning.dodge.duration)
    }
    this.player.attacking = f.phase === 'windup' || f.phase === 'active'
    f.step(dt)
    if (f.struck) this.strike(c)
    this.updateEnemies(dt, c)
    this.danger = this.enemies.some((e) => e.state !== 'idle' && e.state !== 'dead') ? 3 : Math.max(0, this.danger - dt)
    const showVitals = this.danger > 0 || f.health < combatTuning.health
    this.game.setVitals(showVitals ? { health: f.health / combatTuning.health, stamina: f.stamina / combatTuning.stamina } : null)
    if (f.health <= 0) this.fall()
  }

  render(_a: number, frameTime: number): void {
    const f = this.fighter
    // Staff swing: raise in windup, sweep through in active, settle in recover.
    const goal = f.phase === 'windup' ? (f.attack === 'heavy' ? -2.4 : -1.6) : f.phase === 'active' ? 0.9 : -0.25
    this.staff.rotation.x += (goal - this.staff.rotation.x) * (1 - Math.exp(-(f.phase === 'active' ? 40 : 14) * frameTime))
    this.staff.visible = f.phase !== 'idle' || this.danger > 0 // only out while fighting
    this.staff.rotation.z = f.combo === 2 && f.phase !== 'idle' ? 0.6 : 0
    for (const e of this.enemies) {
      e.root.position.copy(e.body.position)
      e.root.rotation.y = e.body.facing
      const rear = e.state === 'telegraph' ? 1 : 0
      e.figure.root.rotation.x += ((rear ? -0.25 : 0.35) - e.figure.root.rotation.x) * (1 - Math.exp(-10 * frameTime))
      e.figure.update(e.state === 'approach' ? e.body.speed : 0, 1.8, 4.4, frameTime)
      e.figure.setOpacity(e.state === 'dead' ? Math.max(0, 1 - e.t) : 1)
    }
  }

  private strike(c: CharacterController): void {
    const spec = combatTuning[this.fighter.attack]
    const mult = DIFFICULTY[this.settings.difficulty].damageDealt
    _fwd.set(-Math.sin(c.facing), 0, -Math.cos(c.facing))
    const centre = c.position.clone().addScaledVector(_fwd, spec.reach)
    let landed = false
    for (const e of this.enemies) {
      if (e.state === 'dead' || e.body.position.distanceTo(centre) > spec.radius + 0.4) continue
      e.health -= spec.damage * mult * (this.fighter.combo === 2 ? 1.25 : 1)
      landed = true
      if (e.state === 'idle') e.state = 'alert'
      if (e.health <= 0) {
        e.state = 'dead'
        e.t = 0
        if (this.token === e) this.token = null
      } else if (this.fighter.attack === 'heavy' && (e.state === 'telegraph' || e.state === 'approach')) {
        e.state = 'recover' // a heavy blow staggers
        e.t = 0
        if (this.token === e) this.token = null
      }
    }
    if (landed) {
      this.hitStop = combatTuning.hitStop
      this.audio.play('hit')
    }
    if (this.enemies.length && this.enemies.every((e) => e.state === 'dead')) {
      this.facts.set('combat.nest_cleared', true, 'combat')
      this.game.notify('The chamber falls quiet.')
    }
  }

  private updateEnemies(dt: number, c: CharacterController): void {
    const d = DIFFICULTY[this.settings.difficulty]
    const t = combatTuning.enemy
    const heard = hearingRadius(c.speed, this.fighter.busy)
    for (const e of this.enemies) {
      e.t += dt
      _to.subVectors(c.position, e.body.position).setY(0)
      const dist = _to.length()
      const face = Math.atan2(-_to.x, -_to.z)
      let move = { x: 0, z: 0, run: false }
      switch (e.state) {
        case 'idle':
          if (dist < heard) this.set(e, 'alert')
          break
        case 'alert':
          e.body.facing = face
          if (e.t > 0.6) this.set(e, d.pursue ? 'approach' : 'idle') // Story mode: they hiss and settle
          break
        case 'approach':
          if (dist > t.giveUp) {
            this.set(e, 'idle')
            break
          }
          if (dist < t.reach && (!this.token || this.token === e)) {
            this.token = e
            this.set(e, 'telegraph')
            this.audio.play('creak', 1.4) // telegraph: the dweller's ice-creak warning
            break
          }
          if (dist > t.reach * 0.8) move = { x: _to.x / dist, z: _to.z / dist, run: false }
          break
        case 'telegraph':
          e.body.facing = face
          e.figure.setGlow(0x9fd0ff, 0.4 + 0.4 * Math.sin(e.t * 30)) // pale shimmer telegraph
          if (e.t > d.telegraph) this.set(e, 'attack')
          break
        case 'attack':
          if (!e.hit && e.t > t.lunge * 0.5) {
            e.hit = true
            if (dist < t.reach + 0.3) {
              const taken = this.fighter.hurt(t.damage * d.damageTaken)
              if (taken > 0) this.game.notify('You are struck.')
            }
          }
          if (e.t > t.lunge) this.set(e, 'recover')
          break
        case 'recover':
          if (this.token === e) this.token = null
          if (e.t > t.recover) this.set(e, 'approach')
          break
        case 'dead':
          break
      }
      if (e.state !== 'dead') e.body.step(move, dt)
    }
  }

  private set(e: Enemy, state: EnemyState): void {
    if (e.state === 'telegraph') e.figure.setGlow(0x000000, 0)
    e.state = state
    e.t = 0
    e.hit = false
  }

  /** Falling is never a game over (GDD §13): wake at the chamber's edge; the nest settles. */
  private fall(): void {
    const c = this.player.controller!
    const [x, y, z, facing] = NEST.respawn
    c.teleport(new Vector3(x, y, z), facing)
    this.fighter.reset()
    this.token = null
    for (const e of this.enemies) {
      if (e.state === 'dead') continue
      e.body.teleport(e.home, 0)
      e.health = combatTuning.enemy.health
      this.set(e, 'idle')
    }
    this.game.notify('You are driven back. You wake at the edge of the chamber.')
  }
}
