import type { Ambience } from '../engine/audio'
import { interactablesIn } from './interactables'

/** Zone catalogue: file, environment and the content the level must match. */
export interface ZoneDef {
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
}

export const zones = {
  test_course: {
    file: 'assets/zones/test_course.glb',
    interactables: [],
    environment: { background: 0x9fb3c8, fog: [35, 130], ambience: 'wind', interiorAmbience: 'interior' },
  },
  /** Zone A (Stage 4 greybox; layout is a proposal, docs/LEVEL_VILLAGE.md). Dusk, snow. */
  village: {
    file: 'assets/zones/village.glb',
    interactables: interactablesIn('village'),
    environment: { background: 0x6e7c90, fog: [30, 140], ambience: 'wind', interiorAmbience: 'interior' },
  },
  /** Zone B (Stage 4 greybox; docs/LEVEL_SANCTUARY.md). Under the burial mound. */
  sanctuary: {
    file: 'assets/zones/sanctuary.glb',
    interactables: interactablesIn('sanctuary'),
    environment: { background: 0x0b0c0e, fog: [8, 45], interior: true, ambience: 'cave' },
  },
} as const satisfies Record<string, ZoneDef>

export type ZoneId = keyof typeof zones
