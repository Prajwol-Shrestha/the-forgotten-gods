import { Data3DTexture, LinearFilter, RGBAFormat, UnsignedByteType } from 'three'

type RGB = readonly [number, number, number]

/**
 * A colour grade as data (one per zone/time of day, D-54 rule "one colour script per zone").
 * Applied after tone mapping, in display space, through a 3D LUT. All neutral values give identity.
 */
export interface Grade {
  /** Lift / gamma / gain per channel (ASC-CDL-like). Neutral: 0 / 1 / 1. */
  lift: RGB
  gamma: RGB
  gain: RGB
  /** Around mid-grey; 1 = unchanged. */
  contrast: number
  /** 0 = greyscale, 1 = unchanged. */
  saturation: number
  /** Split toning: colour pushed into shadows and highlights; strength 0 = off. */
  shadowTint: RGB
  highlightTint: RGB
  splitStrength: number
}

export const NEUTRAL_GRADE: Grade = {
  lift: [0, 0, 0],
  gamma: [1, 1, 1],
  gain: [1, 1, 1],
  contrast: 1,
  saturation: 1,
  shadowTint: [0.5, 0.5, 0.5],
  highlightTint: [0.5, 0.5, 0.5],
  splitStrength: 0,
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

/** Grades one display-space colour (each channel 0..1). Pure; used to build the LUT and in tests. */
export function gradeColor(g: Grade, r: number, gr: number, b: number): [number, number, number] {
  const c = [r, gr, b]
  for (let i = 0; i < 3; i++) {
    let v = c[i]! * g.gain[i]! + g.lift[i]! * (1 - c[i]!)
    v = Math.pow(Math.max(0, v), 1 / g.gamma[i]!)
    c[i] = (v - 0.5) * g.contrast + 0.5
  }
  const luma = 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!
  const l = clamp01(luma)
  const ws = (1 - l) * (1 - l) * g.splitStrength
  const wh = l * l * g.splitStrength
  for (let i = 0; i < 3; i++) {
    let v = luma + (c[i]! - luma) * g.saturation
    v += (g.shadowTint[i]! - 0.5) * ws + (g.highlightTint[i]! - 0.5) * wh
    c[i] = clamp01(v)
  }
  return c as [number, number, number]
}

/** RGBA8 3D LUT data (size³ texels, red fastest), as LUTPass expects. */
export function gradeLUTData(g: Grade, size = 32): Uint8Array {
  const data = new Uint8Array(size * size * size * 4)
  let k = 0
  for (let b = 0; b < size; b++)
    for (let gr = 0; gr < size; gr++)
      for (let r = 0; r < size; r++) {
        const out = gradeColor(g, r / (size - 1), gr / (size - 1), b / (size - 1))
        data[k++] = Math.round(out[0] * 255)
        data[k++] = Math.round(out[1] * 255)
        data[k++] = Math.round(out[2] * 255)
        data[k++] = 255
      }
  return data
}

export function gradeLUT(g: Grade, size = 32): Data3DTexture {
  const tex = new Data3DTexture(gradeLUTData(g, size), size, size, size)
  tex.format = RGBAFormat
  tex.type = UnsignedByteType
  tex.minFilter = tex.magFilter = LinearFilter
  tex.unpackAlignment = 1
  tex.needsUpdate = true
  return tex
}
