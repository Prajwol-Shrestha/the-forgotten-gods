import { describe, expect, it } from 'vitest'
import { gradeColor, gradeLUTData, NEUTRAL_GRADE } from './grade'

describe('colour grade', () => {
  it('neutral grade is identity (LUT corners and a mid value)', () => {
    expect(gradeColor(NEUTRAL_GRADE, 0.2, 0.5, 0.8).map((v) => +v.toFixed(6))).toEqual([0.2, 0.5, 0.8])
    const d = gradeLUTData(NEUTRAL_GRADE, 4)
    expect([...d.slice(0, 4)]).toEqual([0, 0, 0, 255])
    expect([...d.slice(-4)]).toEqual([255, 255, 255, 255])
  })

  it('saturation 0 gives grey; split toning tints shadows and highlights apart', () => {
    const [r, g, b] = gradeColor({ ...NEUTRAL_GRADE, saturation: 0 }, 0.9, 0.2, 0.1)
    expect(r).toBeCloseTo(g, 6)
    expect(g).toBeCloseTo(b, 6)
    const split = { ...NEUTRAL_GRADE, shadowTint: [0.3, 0.45, 0.7] as const, highlightTint: [0.7, 0.55, 0.35] as const, splitStrength: 0.3 }
    const dark = gradeColor(split, 0.1, 0.1, 0.1)
    const light = gradeColor(split, 0.9, 0.9, 0.9)
    expect(dark[2]).toBeGreaterThan(dark[0]) // cool shadows
    expect(light[0]).toBeGreaterThan(light[2]) // warm highlights
  })
})
