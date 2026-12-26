import { describe, expect, it } from 'vitest'
import { DEFAULT_BINDINGS, parseBindings, rebind } from './bindings'

describe('bindings', () => {
  it('rebinding moves a key away from its previous action', () => {
    const b = rebind(DEFAULT_BINDINGS, 'interact', 'KeyW')
    expect(b.interact).toEqual(['KeyW', 'KeyE'])
    expect(b.forward).toEqual(['ArrowUp'])
    expect(DEFAULT_BINDINGS.forward).toEqual(['KeyW', 'ArrowUp']) // input not mutated
  })

  it('parses saved bindings over defaults, ignoring junk', () => {
    const { bindings, warnings } = parseBindings(JSON.stringify({ forward: ['KeyZ'], fly: ['Space'], run: 'Shift' }))
    expect(bindings.forward).toEqual(['KeyZ'])
    expect(bindings.run).toEqual(DEFAULT_BINDINGS.run)
    expect(warnings).toEqual(['ignored unknown action "fly"', 'ignored invalid binding for "run"'])
    expect(parseBindings('{bad').warnings[0]).toMatch(/unreadable/)
    expect(parseBindings(null).bindings).toEqual(DEFAULT_BINDINGS)
  })
})
