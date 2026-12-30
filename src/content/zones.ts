import type { Ambience } from '../engine/audio'
import type { Grade } from '../engine/grade'
import type { SkySettings } from '../engine/sky'
import { interactablesIn } from './interactables'

/**
 * A zone's look (D-54 B1): lighting, sky, fog and grade as data, so every zone and
 * every future building uses the same pipeline with its own settings. Colours are sRGB hex.
 */
export interface ZoneLook {
  /** Image-based lighting: file under public/assets/hdri (without .hdr), strength, yaw. */
  hdri?: { file: string; intensity: number; rotationDeg: number }
  /** Multiplier for the zone's hemisphere fill (0 when IBL replaces it). */
  hemi: number
  /** Tone-mapping exposure (AgX). */
  exposure: number
  sun?: { color: number; intensity: number; elevationDeg: number; azimuthDeg: number }
  sky?: SkySettings
  /** Height fog (density per m, falloff per m) or plain linear fog (near/far). */
  fog: { color: number; density: number; falloff: number } | { color: number; near: number; far: number }
  grade: Grade
  /** Pooled warm lights placed at the nearest LIGHT_ hearth anchors (interior-volume fallback). */
  warmLights?: { count: number; color: number; intensity: number; distance: number }
  /** Sky-light strength inside interior volumes, relative to outside (no baked occlusion yet). */
  interiorEnv?: number
  post: { vignette: number; grain: number }
}

/** Zone catalogue: file, environment and the content the level must match. */
/**
 * The five regions of Aethra (Lore Bible). Morhal/Nythvale is only the opening:
 * each region brings its own architecture kit, materials, vegetation, weather,
 * look (zones.look) and soundscape (content/audio). Shared code, per-region data (D-55).
 */
export type RegionId = 'nythvale' | 'verdant_reach' | 'ashen_peaks' | 'thalassar' | 'solmere'

export interface ZoneDef {
  /** Region whose asset kit and audio folder this zone draws on. */
  region: RegionId
  /** Path under public/. */
  file: string
  /** INT_ ids that must exist in the level (and vice versa). */
  interactables: readonly string[]
  environment: {
    background: number
    fog: [near: number, far: number]
    /** Enclosed: no sun, ambient only. */
    interior?: boolean
    /** Default ambience bed, and the one used inside interior CAM_ volumes (if different). */
    ambience?: Ambience
    interiorAmbience?: Ambience
  }
  /** Rendering look; zones without one keep the legacy hemisphere + linear fog. */
  look?: ZoneLook
}

export const zones = {
  test_course: {
    region: 'nythvale',
    file: 'assets/zones/test_course.glb',
    interactables: [],
    environment: { background: 0x9fb3c8, fog: [35, 130], ambience: 'wind', interiorAmbience: 'interior' },
  },
  /** Zone A (Stage 4 greybox; layout is a proposal, docs/LEVEL_VILLAGE.md). Dusk, snow. */
  village: {
    region: 'nythvale',
    file: 'assets/zones/village.glb',
    interactables: interactablesIn('village'),
    environment: { background: 0x6e7c90, fog: [30, 140], ambience: 'wind', interiorAmbience: 'interior' },
    /** Winter dusk: low sun in the south-west, cold blue snow and sky, amber interiors. */
    look: {
      hdri: { file: 'rural_winter_roadside_1k', intensity: 0.32, rotationDeg: 0 },
      hemi: 0,
      exposure: 1.0,
      sun: { color: 0xffc89a, intensity: 4.2, elevationDeg: 19, azimuthDeg: 235 },
      sky: { zenith: 0x2b3a55, horizon: 0x9aa8bd, ground: 0x5d6673, sunGlow: 0xffb27a, sunGlowIntensity: 1.6, clouds: 0.5 },
      fog: { color: 0x8e9cb2, density: 0.0065, falloff: 0.08 },
      grade: {
        lift: [0.0, 0.004, 0.014],
        gamma: [0.97, 1, 1.03],
        gain: [1.03, 1, 0.96],
        contrast: 1.14,
        saturation: 0.95,
        shadowTint: [0.4, 0.47, 0.62],
        highlightTint: [0.62, 0.53, 0.42],
        splitStrength: 0.16,
      },
      warmLights: { count: 4, color: 0xff9a4a, intensity: 8, distance: 10 },
      interiorEnv: 0.42,
      post: { vignette: 0.28, grain: 0.025 },
    },
  },
  /** Mission 2 (docs/MISSION2_DESIGN.md): Kethven, the stone-cutters' hamlet north of Morhal. */
  kethven: {
    region: 'nythvale',
    file: 'assets/zones/kethven.glb',
    interactables: interactablesIn('kethven'),
    environment: { background: 0x6a788c, fog: [30, 140], ambience: 'wind', interiorAmbience: 'interior' },
    /** Same winter dusk as Morhal, tuned a shade colder: the stream valley holds the mist. */
    look: {
      hdri: { file: 'rural_winter_roadside_1k', intensity: 0.32, rotationDeg: 0 },
      hemi: 0,
      exposure: 0.98,
      sun: { color: 0xffc89a, intensity: 4.0, elevationDeg: 19, azimuthDeg: 235 },
      sky: { zenith: 0x27354f, horizon: 0x97a6bc, ground: 0x596372, sunGlow: 0xffb27a, sunGlowIntensity: 1.5, clouds: 0.56 },
      fog: { color: 0x8696ac, density: 0.0075, falloff: 0.085 },
      grade: {
        lift: [0.0, 0.004, 0.016],
        gamma: [0.97, 1, 1.035],
        gain: [1.03, 1, 0.96],
        contrast: 1.15,
        saturation: 0.93,
        shadowTint: [0.39, 0.47, 0.63],
        highlightTint: [0.61, 0.53, 0.42],
        splitStrength: 0.17,
      },
      warmLights: { count: 4, color: 0xff9a4a, intensity: 8, distance: 10 },
      interiorEnv: 0.42,
      post: { vignette: 0.3, grain: 0.026 },
    },
  },
  /** Zone B (Stage 4 greybox; docs/LEVEL_SANCTUARY.md). Under the burial mound. */
  sanctuary: {
    region: 'nythvale',
    file: 'assets/zones/sanctuary.glb',
    interactables: interactablesIn('sanctuary'),
    environment: { background: 0x0b0c0e, fog: [8, 45], interior: true, ambience: 'cave' },
    /** Under the mound: cold teal pool light, no sky. */
    look: {
      hemi: 1,
      exposure: 1.05,
      fog: { color: 0x0b0d10, near: 8, far: 45 },
      grade: {
        lift: [0.01, 0.018, 0.022],
        gamma: [0.97, 1, 1.02],
        gain: [0.96, 1.01, 1.03],
        contrast: 1.1,
        saturation: 0.8,
        shadowTint: [0.38, 0.5, 0.55],
        highlightTint: [0.52, 0.56, 0.55],
        splitStrength: 0.18,
      },
      post: { vignette: 0.35, grain: 0.03 },
    },
  },
} as const satisfies Record<string, ZoneDef>

export type ZoneId = keyof typeof zones
