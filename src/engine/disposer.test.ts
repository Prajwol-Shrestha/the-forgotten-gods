import { describe, expect, it, vi } from 'vitest'
import { BoxGeometry, Mesh, MeshStandardMaterial, Texture } from 'three'
import { Disposer } from './disposer'

describe('Disposer', () => {
  it('releases tracked items in reverse order', () => {
    const d = new Disposer()
    const order: number[] = []
    d.track(() => order.push(1))
    d.track({ dispose: () => order.push(2) })
    expect(d.dispose()).toBe(2)
    expect(order).toEqual([2, 1])
  })

  it('aborts its signal so listeners detach', () => {
    const d = new Disposer()
    const target = new EventTarget()
    const handler = vi.fn()
    target.addEventListener('ping', handler, { signal: d.signal })
    d.dispose()
    target.dispatchEvent(new Event('ping'))
    expect(handler).not.toHaveBeenCalled()
  })

  it('throws when tracking after dispose', () => {
    const d = new Disposer()
    d.dispose()
    expect(() => d.track(() => {})).toThrow()
  })

  it('tracks geometry, material and textures of an object tree once each', () => {
    const d = new Disposer()
    const geo = new BoxGeometry()
    const tex = new Texture()
    const mat = new MeshStandardMaterial({ map: tex })
    const spies = [vi.spyOn(geo, 'dispose'), vi.spyOn(mat, 'dispose'), vi.spyOn(tex, 'dispose')]
    const a = new Mesh(geo, mat)
    a.add(new Mesh(geo, mat))
    d.trackObject(a)
    expect(d.dispose()).toBe(3)
    for (const s of spies) expect(s).toHaveBeenCalledTimes(1)
  })
})
