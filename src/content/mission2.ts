/**
 * Mission 2: Kethven, the Kept Name (docs/MISSION2_DESIGN.md).
 * The shrine's four turning stones must show the road-stone rite in order.
 */
export const RITE_STEPS = ['cut', 'carry', 'name', 'let_go'] as const
export type RiteStep = (typeof RITE_STEPS)[number]
export const RITE_SOLUTION: readonly RiteStep[] = ['cut', 'carry', 'name', 'let_go']

export const riteStepLabels: Record<RiteStep, string> = {
  cut: 'Cut',
  carry: 'Carry',
  name: 'Name',
  let_go: 'Let go',
}

/** True when the four turning stones show Cut → Carry → Name → Let go. */
export const riteSolved = (steps: readonly (RiteStep | null)[]): boolean =>
  RITE_SOLUTION.every((s, i) => steps[i] === s)
