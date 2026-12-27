/**
 * Player settings (systems §16), stored apart from saves so they survive new games.
 * Unknown or malformed values fall back to defaults.
 */
export type Difficulty = 'story' | 'normal' | 'hard'

export interface Settings {
  difficulty: Difficulty
  /** Mouse look multiplier (1 = default). */
  sensitivity: number
  invertY: boolean
  master: number
  ambience: number
  sfx: number
  music: number
  /** Strain distortion intensity, 0..1 (accessibility). */
  distortion: number
  /** UI text scale (accessibility). */
  textScale: number
  highContrast: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  difficulty: 'normal',
  sensitivity: 1,
  invertY: false,
  master: 0.8,
  ambience: 0.6,
  sfx: 0.75,
  music: 0.45,
  distortion: 1,
  textScale: 1,
  highContrast: false,
}

export const SETTINGS_KEY = 'aethra.settings.v1'

/** Damage taken and dealt, and enemy telegraph length, per difficulty (systems §11). */
export const DIFFICULTY: Record<Difficulty, { damageTaken: number; damageDealt: number; telegraph: number; pursue: boolean }> = {
  story: { damageTaken: 0.35, damageDealt: 2, telegraph: 1.4, pursue: false },
  normal: { damageTaken: 1, damageDealt: 1, telegraph: 0.85, pursue: true },
  hard: { damageTaken: 1.5, damageDealt: 0.8, telegraph: 0.55, pursue: true },
}

export function parseSettings(text: string | null): Settings {
  const s = { ...DEFAULT_SETTINGS }
  if (!text) return s
  try {
    const raw = JSON.parse(text) as Record<string, unknown>
    for (const k of Object.keys(s) as (keyof Settings)[]) {
      if (typeof raw[k] === typeof s[k]) (s as Record<string, unknown>)[k] = raw[k]
    }
    if (!(s.difficulty in DIFFICULTY)) s.difficulty = 'normal'
  } catch {
    /* defaults */
  }
  return s
}

/** The live settings object; listeners re-apply on change. */
export class SettingsStore {
  readonly value: Settings
  private readonly listeners = new Set<(s: Settings) => void>()

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'>) {
    this.value = parseSettings(storage.getItem(SETTINGS_KEY))
  }

  set<K extends keyof Settings>(key: K, value: Settings[K]): void {
    this.value[key] = value
    this.storage.setItem(SETTINGS_KEY, JSON.stringify(this.value))
    for (const l of this.listeners) l(this.value)
  }

  /** Calls `apply` now and on every change. */
  watch(apply: (s: Settings) => void): void {
    this.listeners.add(apply)
    apply(this.value)
  }
}
