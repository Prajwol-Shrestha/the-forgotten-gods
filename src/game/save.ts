import { validateFacts, type FactRegistry } from './facts'

/**
 * Versioned saves (architecture §13.1).
 *
 * Schema changelog (newest last):
 *   v1 (2026-12-26): first schema. data = { player, facts }.
 *
 * Breaking bumps raise OLDEST_SUPPORTED instead of adding a migration; note them here.
 */
export const SCHEMA_VERSION = 1
export const OLDEST_SUPPORTED = 1
export const SAVE_FORMAT = 'aethra-save'

export interface PlayerSave {
  position: [number, number, number] | null
  facing: number
  health: number
  stamina: number
}

export interface SaveData {
  player: PlayerSave
  facts: Record<string, boolean | number | string>
}

export interface SaveEnvelope {
  format: typeof SAVE_FORMAT
  schemaVersion: number
  build: string
  savedAt: string
  zoneId: string
  checksum: string
  data: SaveData
}

/** A migration lifts raw data from version n to n + 1. Pure; unit-tested with a fixture. */
export type Migration = (data: Record<string, unknown>) => Record<string, unknown>

export interface SaveSchema {
  version: number
  oldestSupported: number
  /** migrations[n] upgrades v(n) → v(n+1). */
  migrations: Record<number, Migration>
  /** Routine content renames: old fact key → new key, applied after migrations. */
  renames: Record<string, string>
  registry: FactRegistry
}

export type LoadResult =
  | { ok: true; envelope: SaveEnvelope; warnings: string[] }
  | { ok: false; reason: 'damaged' | 'newer' | 'too-old'; message: string }

export function createSave(
  schema: Pick<SaveSchema, 'version'>,
  zoneId: string,
  data: SaveData,
  build: string,
  now = new Date(),
): SaveEnvelope {
  return {
    format: SAVE_FORMAT,
    schemaVersion: schema.version,
    build,
    savedAt: now.toISOString(),
    zoneId,
    checksum: checksum(data),
    data,
  }
}

export function serialiseSave(e: SaveEnvelope): string {
  return JSON.stringify(e)
}

/** Parse → integrity → migrate → renames → validate (§13.1 steps 1–3; step 4 is the zone loader's). */
export function loadSave(text: string, schema: SaveSchema, opts: { bestEffort?: boolean } = {}): LoadResult {
  let raw: Record<string, unknown>
  try {
    raw = JSON.parse(text) as Record<string, unknown>
  } catch {
    return { ok: false, reason: 'damaged', message: 'This save is damaged (not valid JSON).' }
  }
  if (raw?.format !== SAVE_FORMAT || typeof raw.schemaVersion !== 'number' || typeof raw.data !== 'object' || !raw.data) {
    return { ok: false, reason: 'damaged', message: 'This save is damaged (not an Aethra save).' }
  }
  if (raw.checksum !== checksum(raw.data)) {
    return { ok: false, reason: 'damaged', message: 'This save is damaged (checksum mismatch).' }
  }
  const from = raw.schemaVersion
  if (from > schema.version) {
    return { ok: false, reason: 'newer', message: `This save comes from a newer version of the game (save v${from}, game v${schema.version}). It was not changed.` }
  }
  const warnings: string[] = []
  let data = raw.data as Record<string, unknown>
  if (from < schema.oldestSupported) {
    if (!opts.bestEffort) {
      return { ok: false, reason: 'too-old', message: `This save (v${from}) is older than the oldest supported version (v${schema.oldestSupported}). Export it to keep it, then start a new game.` }
    }
    warnings.push(`best-effort load of unsupported v${from}: migrations skipped`)
  } else {
    for (let v = from; v < schema.version; v++) {
      const m = schema.migrations[v]
      if (!m) return { ok: false, reason: 'too-old', message: `No migration from save v${v} to v${v + 1}.` }
      data = m(data)
    }
  }

  const facts = { ...((data.facts as Record<string, unknown>) ?? {}) }
  for (const [oldKey, newKey] of Object.entries(schema.renames)) {
    if (oldKey in facts) {
      if (!(newKey in facts)) facts[newKey] = facts[oldKey]
      delete facts[oldKey]
    }
  }
  const validated = validateFacts(schema.registry, facts)
  warnings.push(...validated.warnings)
  const player = validatePlayer(data.player, warnings)

  const cleanData: SaveData = { player, facts: validated.values }
  return {
    ok: true,
    envelope: { ...(raw as unknown as SaveEnvelope), schemaVersion: schema.version, checksum: checksum(cleanData), data: cleanData },
    warnings,
  }
}

function validatePlayer(p: unknown, warnings: string[]): PlayerSave {
  const o = (p ?? {}) as Record<string, unknown>
  const num = (v: unknown, d: number, name: string) => {
    if (typeof v === 'number' && Number.isFinite(v)) return v
    warnings.push(`player.${name} invalid; using ${d}`)
    return d
  }
  const pos = o.position
  const position =
    Array.isArray(pos) && pos.length === 3 && pos.every((n) => typeof n === 'number' && Number.isFinite(n))
      ? (pos as [number, number, number])
      : null
  if (pos !== null && position === null) warnings.push('player.position invalid; the zone spawn will be used')
  return { position, facing: num(o.facing, 0, 'facing'), health: num(o.health, 1, 'health'), stamina: num(o.stamina, 1, 'stamina') }
}

/** FNV-1a over canonical JSON (sorted keys), so key order never breaks the checksum. */
export function checksum(value: unknown): string {
  const s = canonical(value)
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}`
  }
  return JSON.stringify(v) ?? 'null'
}

/** Minimal storage surface (localStorage in the browser, a Map in tests). */
export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export type SlotId = 'auto' | 'manual1' | 'manual2' | 'manual3'

/**
 * Slots with a backup: writing first copies the current save to `<slot>.backup`,
 * then replaces the slot. A failed write (e.g. quota) throws before the slot
 * changes, and a damaged slot falls back to its backup on load.
 */
export class SaveSlots {
  constructor(
    private readonly storage: KeyValueStorage,
    private readonly schema: SaveSchema,
    private readonly prefix = 'aethra.save.',
  ) {}

  write(slot: SlotId, envelope: SaveEnvelope): void {
    const key = this.prefix + slot
    const current = this.storage.getItem(key)
    if (current !== null) this.storage.setItem(key + '.backup', current)
    this.storage.setItem(key, serialiseSave(envelope))
  }

  read(slot: SlotId): LoadResult & { fromBackup?: boolean } {
    const key = this.prefix + slot
    const text = this.storage.getItem(key)
    if (text === null) return { ok: false, reason: 'damaged', message: 'Empty slot.' }
    const result = loadSave(text, this.schema)
    if (result.ok || result.reason !== 'damaged') return result
    const backup = this.storage.getItem(key + '.backup')
    if (backup === null) return result
    const fallback = loadSave(backup, this.schema)
    return fallback.ok ? { ...fallback, fromBackup: true, warnings: [result.message, ...fallback.warnings] } : result
  }

  /** Raw text for export (kept even when it can't be loaded). */
  export(slot: SlotId): string | null {
    return this.storage.getItem(this.prefix + slot)
  }

  /** Imports exported text into a slot if it loads; returns the problem otherwise. */
  import(slot: SlotId, text: string): string | null {
    const result = loadSave(text, this.schema)
    if (!result.ok) return result.message
    this.write(slot, result.envelope)
    return null
  }

  /** Slot summary for menus, or null when empty/unreadable. */
  info(slot: SlotId): { savedAt: string; zoneId: string } | null {
    try {
      const raw = JSON.parse(this.storage.getItem(this.prefix + slot) ?? 'null') as SaveEnvelope | null
      return raw && typeof raw.savedAt === 'string' ? { savedAt: raw.savedAt, zoneId: String(raw.zoneId) } : null
    } catch {
      return null
    }
  }
}
