import { Vector3 } from 'three'
import { facts as factRegistry, type GameFacts } from '../content/facts'
import { zones, type ZoneId } from '../content/zones'
import type { AssetCache } from '../engine/assets'
import { formatIssue } from '../engine/level'
import { EventBus } from './events'
import { Facts, type FactEvents } from './facts'
import type { PlayerSystem } from './player'
import type { Game } from './runtime'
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

/**
 * Narrative session: facts, events, zone travel and saves. Loading a save
 * reuses the zone-transition path (architecture §22.5): restore facts →
 * enter the saved zone → place the traveller (or the spawn, if invalid).
 */
export class Session {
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

  builder(id: ZoneId) {
    return zoneBuilder(id, this.assets, (issues) => this.game.reportIssues(issues.map(formatIssue)))
  }

  enter(id: ZoneId) {
    return this.game.enterZone(this.builder(id))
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
    const zone = await this.enter(zoneId as ZoneId)
    if (!zone) throw new Error('The saved area could not be loaded.')
    const c = this.player.controller!
    const p = data.player.position
    // Position safety (§13.1 step 4): ground must be found just below, else use the spawn.
    const pos = p ? new Vector3(...p) : null
    if (pos && zone.collision.raycast(pos.clone().setY(pos.y + 1), DOWN, 3)) c.teleport(pos, data.player.facing)
    else c.teleport(zone.spawn, zone.spawnFacing)
  }
}
