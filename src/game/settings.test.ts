import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, parseSettings } from './settings'

describe('settings', () => {
  it('falls back per field on bad input', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings('nope')).toEqual(DEFAULT_SETTINGS)
    const s = parseSettings(JSON.stringify({ difficulty: 'impossible', sensitivity: 2, invertY: 'yes' }))
    expect(s.difficulty).toBe('normal')
    expect(s.sensitivity).toBe(2)
    expect(s.invertY).toBe(false)
  })
})
