import { afterEach, describe, expect, it, vi } from 'vitest'
import { Input } from './input'

const canvas = {} as HTMLCanvasElement
let pad: { connected: boolean; buttons: { pressed: boolean }[]; axes: number[] }

function setup() {
  const listen = { addEventListener: () => {} }
  vi.stubGlobal('window', listen)
  vi.stubGlobal('document', { ...listen, pointerLockElement: canvas })
  pad = { connected: true, buttons: Array.from({ length: 16 }, () => ({ pressed: false })), axes: [0, 0, 0, 0] }
  vi.stubGlobal('navigator', { getGamepads: () => [pad] })
  return new Input(canvas, new AbortController().signal)
}

afterEach(() => vi.unstubAllGlobals())

describe('gamepad', () => {
  it('a button press fires its action once; holding counts as down', () => {
    const input = setup()
    pad.buttons[0]!.pressed = true
    input.pollGamepad(0)
    expect(input.down('interact')).toBe(true)
    expect(input.consumePress('interact')).toBe(true)
    input.pollGamepad(16)
    expect(input.consumePress('interact')).toBe(false) // still held: no repeat
  })

  it('left stick moves with a deadzone; right stick looks', () => {
    const input = setup()
    pad.axes = [0.1, -1, 0.6, 0]
    input.pollGamepad(0)
    input.pollGamepad(100)
    expect(input.move()).toEqual({ x: 0, y: 1 })
    expect(input.consumeLook().x).toBeGreaterThan(0)
  })

  it('ignored while not playing (no pointer lock)', () => {
    const input = setup()
    vi.stubGlobal('document', { addEventListener: () => {}, pointerLockElement: null })
    pad.buttons[1]!.pressed = true
    input.pollGamepad(0)
    expect(input.down('dodge')).toBe(false)
  })
})
