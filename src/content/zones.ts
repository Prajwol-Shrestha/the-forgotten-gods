/** Zone catalogue: file, environment and the content the level must match. */
export interface ZoneDef {
  /** Path under public/. */
  file: string
  /** INT_ ids that must exist in the level (and vice versa). */
  interactables: readonly string[]
  environment: { background: number; fog: [near: number, far: number] }
}

export const zones = {
  test_course: {
    file: 'assets/zones/test_course.glb',
    interactables: [],
    environment: { background: 0x9fb3c8, fog: [35, 130] },
  },
  /** Zone A (Stage 4 greybox; layout is a proposal, docs/LEVEL_VILLAGE.md). Dusk, snow. */
  village: {
    file: 'assets/zones/village.glb',
    interactables: [],
    environment: { background: 0x6e7c90, fog: [30, 140] },
  },
} as const satisfies Record<string, ZoneDef>

export type ZoneId = keyof typeof zones
