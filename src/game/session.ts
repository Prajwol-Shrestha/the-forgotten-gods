import { doorGates } from '../content/investigation'
import { Vector3 } from 'three'
import { facts as factRegistry, type GameFacts } from '../content/facts'
import { zones, type ZoneId } from '../content/zones'
import type { AssetCache } from '../engine/assets'
import { formatIssue } from '../engine/level'
import { EventBus } from './events'
import { Facts, type FactEvents } from './facts'
import type { PlayerSystem } from './player'
import type { Game, SpawnPoint, System, Trigger, Zone } from './runtime'
import { createSave, OLDEST_SUPPORTED, SaveSlots, SCHEMA_VERSION, type SaveEnvelope, type SaveSchema, type SlotId } from './save'
import { zoneBuilder } from './zoneLoader'

export const saveSchema: SaveSchema = {
  version: SCHEMA_VERSION,
  oldestSupported: OLDEST_SUPPORTED,
  migrations: {},
  renames: {},
  registry: factRegistry,
}

const DOWN = new Vector3(0, -1, 0)
const _probe = new Vector3()

/**
 * Narrative session: facts, events, zone travel and saves. Loading a save
 * reuses the zone-transition path (architecture §22.5): restore facts →
 * enter the saved zone → place the traveller (or the spawn, if invalid).
 */
export class Session implements System {
  readonly name = 'session'
  private triggers: Trigger[] = []
  /** Doors fire only after the traveller has stood outside every trigger (no ping-pong on arrival). */
  private armed = false
  private travelling = false
  readonly events = new EventBus<FactEvents<GameFacts>>()
  readonly facts = new Facts(factRegistry, this.events)
  readonly slots: SaveSlots

  constructor(
    private readonly game: Game,
    private readonly player: PlayerSystem,
    private readonly assets: AssetCache,
    storage: Storage,
    private readonly build = 'dev',
  ) {
    this.slots = new SaveSlots(storage, saveSchema)
  }

  enterZone(zone: Zone): void {
    this.triggers = zone.triggers
    this.armed = false
  }

  exitZone(): void {
    this.triggers = []
  }

  update(): void {
    const c = this.player.controller
    if (!c || this.travelling) return
    _probe.copy(c.position).setY(c.position.y + 0.9)
    const hit = this.triggers.find((t) => t.box.containsPoint(_probe))
    if (!hit) {
      this.armed = true
      return
    }
    if (!this.armed || !hit.zone) return
    this.armed = false
    const gate = doorGates[hit.id]
    if (gate && !this.facts.evaluate(gate.when)) {
      this.game.notify(gate.barred)
      return
    }
    void this.travel(hit.zone as ZoneId, hit.spawn)
  }

  /** Zone transition through a door: keeps facts, places the traveller at the target spawn. */
  async travel(id: ZoneId, spawn = 'default'): Promise<void> {
    if (!(id in zones)) {
      console.warn(`[session] door to unknown zone "${id}"`)
      return
    }
    this.travelling = true
    try {
      await this.enter(id, (z) => {
        const point = z.spawns.get(spawn)
        if (!point) console.warn(`[session] ${id} has no SPAWN_${spawn}; using the default spawn`)
        return point
      })
      this.save('auto') // autosave at each door
    } finally {
      this.travelling = false
    }
  }

  builder(id: ZoneId) {
    return zoneBuilder(id, this.assets, (issues) => this.game.reportIssues(issues.map(formatIssue)))
  }

  /**
   * Enters a zone. `at` picks the arrival point once the zone is built but before any
   * system sees it, so the traveller and camera start there (no teleport after the fact).
   */
  enter(id: ZoneId, at?: (zone: Omit<Zone, 'disposer'>) => SpawnPoint | undefined) {
    const build = this.builder(id)
    return this.game.enterZone(async (disposer) => {
      const zone = await build(disposer)
      const point = at?.(zone)
      return point ? { ...zone, spawn: point.position, spawnFacing: point.facing } : zone
    })
  }

  /** The current state as a save envelope (saves, dev resume, live reload). */
  capture(): SaveEnvelope {
    const zone = this.game.zone
    const c = this.player.controller
    if (!zone || !c) throw new Error('Nothing to save: no zone loaded')
    return createSave(saveSchema, zone.id, {
      player: { position: c.position.toArray() as [number, number, number], facing: c.facing, health: 1, stamina: 1 },
      facts: this.facts.snapshot(),
    }, this.build)
  }

  save(slot: SlotId): void {
    this.slots.write(slot, this.capture())
  }

  /** Returns warnings (dev) or throws with a player-facing message. */
  async load(slot: SlotId): Promise<string[]> {
    const result = this.slots.read(slot)
    if (!result.ok) throw new Error(result.message)
    await this.apply(result.envelope)
    return result.warnings
  }

  /** Loads a validated envelope through the zone-transition path (§22.5). */
  async apply(envelope: SaveEnvelope): Promise<void> {
    const { zoneId, data } = envelope
    if (!(zoneId in zones)) throw new Error(`This save is from an area that no longer exists ("${zoneId}").`)
    this.facts.restore(data.facts)
    const p = data.player.position
    const pos = p ? new Vector3(...p) : null
    // Position safety (§13.1 step 4): ground must be found just below, else use the spawn.
    const zone = await this.enter(zoneId as ZoneId, (z) =>
      pos && z.collision.raycast(pos.clone().setY(pos.y + 1), DOWN, 3) ? { position: pos, facing: data.player.facing } : undefined,
    )
    if (!zone) throw new Error('The saved area could not be loaded.')
  }
}
