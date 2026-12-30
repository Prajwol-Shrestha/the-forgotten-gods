import type { Ambience, Surface } from '../engine/audio'

/**
 * Audio manifest (D-56). Every file is a sourced recording (see
 * public/assets/audio/CREDITS.md); paths are relative to assets/audio and grouped
 * `<region|shared>/<amb|emit|foot|sfx|ui|music>/name`. New regions add their own
 * folder and entries; nothing here is Nythvale-only except the files under nythvale/.
 */
export interface SoundDef {
  /** One file, or variants picked without immediate repeats. */
  files: readonly string[]
  volume: number
  /** ± playback-rate jitter (0.05 = ±5 %), breaks up repetition. */
  pitch?: number
}

const variants = (base: string, n: number) => Array.from({ length: n }, (_, i) => `${base}_${String(i + 1).padStart(2, '0')}.mp3`)

export const SOUNDS = {
  'foot.snow': { files: variants('shared/foot/snow', 8), volume: 0.55, pitch: 0.06 },
  'foot.wood': { files: variants('shared/foot/wood', 8), volume: 0.5, pitch: 0.05 },
  'foot.stone': { files: variants('shared/foot/stone', 6), volume: 0.5, pitch: 0.05 },
  'foot.ice': { files: variants('shared/foot/ice', 6), volume: 0.5, pitch: 0.06 },
  cloth: { files: variants('shared/sfx/cloth', 4), volume: 0.25, pitch: 0.08 },
  door: { files: variants('shared/sfx/door', 2), volume: 0.6, pitch: 0.04 },
  creak: { files: ['shared/sfx/creak.mp3', 'shared/sfx/creak_short.mp3'], volume: 0.35, pitch: 0.08 },
  page: { files: ['shared/ui/page.mp3'], volume: 0.45, pitch: 0.06 },
  discovery: { files: ['shared/ui/discovery.mp3'], volume: 0.35 },
  swing: { files: ['shared/sfx/swing.mp3'], volume: 0.5, pitch: 0.08 },
  'swing.heavy': { files: ['shared/sfx/swing_heavy.mp3'], volume: 0.55, pitch: 0.05 },
  hit: { files: ['shared/sfx/hit.mp3'], volume: 0.7, pitch: 0.1 },
  'echo.enter': { files: ['shared/sfx/echo_bowl.mp3'], volume: 0.45, pitch: 0.03 },
  // Villager voices: a wordless hum or grunt as each line starts (no recorded dialogue).
  'voice.custodian': { files: ['01', '02', '04', '05'].map((n) => `shared/voice/custodian_${n}.mp3`), volume: 0.5, pitch: 0.04 },
  'voice.widow': { files: variants('shared/voice/widow', 5), volume: 0.5, pitch: 0.04 },
  'voice.elder': { files: variants('shared/voice/elder', 3), volume: 0.5, pitch: 0.03 },
  'voice.hunter': { files: variants('shared/voice/hunter', 4), volume: 0.6, pitch: 0.05 },
  'voice.child': { files: variants('shared/voice/child', 4), volume: 0.45, pitch: 0.05 },
  // Mission 2 (Kethven) roles reuse the existing CC0 hum/grunt clips, pitched per role (no new audio).
  'voice.innkeeper': { files: variants('shared/voice/widow', 5), volume: 0.5, pitch: 0.04 },
  'voice.carver': { files: variants('shared/voice/elder', 3), volume: 0.45, pitch: 0.02 },
  'voice.warden': { files: variants('shared/voice/hunter', 4), volume: 0.55, pitch: 0.04 },
  'voice.shrine_keeper': { files: ['01', '02', '04', '05'].map((n) => `shared/voice/custodian_${n}.mp3`), volume: 0.45, pitch: 0.06 },
} as const satisfies Record<string, SoundDef>

export type SoundId = keyof typeof SOUNDS

export const FOOTSTEP_SOUND: Record<Surface, SoundId> = {
  snow: 'foot.snow',
  wood: 'foot.wood',
  stone: 'foot.stone',
  ice: 'foot.ice',
}

/** Looping streamed layers per ambience; crossfaded as the player moves between them. */
export const AMBIENCE_LAYERS: Record<Ambience, readonly { file: string; volume: number }[]> = {
  wind: [
    { file: 'nythvale/amb/wind_cold.mp3', volume: 0.75 },
    { file: 'nythvale/amb/wind_trees.mp3', volume: 0.45 },
    { file: 'nythvale/amb/crows_far.mp3', volume: 0.3 },
  ],
  lake: [
    { file: 'nythvale/amb/wind_storm.mp3', volume: 0.55 },
    { file: 'nythvale/amb/ice_lake.mp3', volume: 0.7 },
  ],
  interior: [{ file: 'nythvale/amb/wind_walls.mp3', volume: 0.4 }],
  cave: [{ file: 'shared/amb/cave_drips.mp3', volume: 0.8 }],
  silence: [],
}

/** Spatial loops placed in the world (hearths now; braziers, rivers, surf later). */
export const EMITTERS = {
  hearth: { file: 'shared/emit/fire_hearth.mp3', volume: 0.9, refDistance: 1.5, maxDistance: 22 },
} as const

export type MusicId = 'explore' | 'tension' | 'sanctuary'

/** Music cues: played, then a rest before repeating, so a cue never drones on. */
export const MUSIC: Record<MusicId, { file: string; volume: number; restSeconds: [number, number] }> = {
  explore: { file: 'nythvale/music/explore.mp3', volume: 0.55, restSeconds: [60, 140] },
  tension: { file: 'nythvale/music/tension.mp3', volume: 0.6, restSeconds: [0, 0] },
  sanctuary: { file: 'nythvale/music/sanctuary.mp3', volume: 0.5, restSeconds: [40, 90] },
}

/** Every file the manifest references (for the existence test and preloading). */
export function allAudioFiles(): string[] {
  return [
    ...Object.values(SOUNDS).flatMap((s) => s.files),
    ...Object.values(AMBIENCE_LAYERS).flatMap((l) => l.map((x) => x.file)),
    ...Object.values(EMITTERS).map((e) => e.file),
    ...Object.values(MUSIC).map((m) => m.file),
  ]
}
