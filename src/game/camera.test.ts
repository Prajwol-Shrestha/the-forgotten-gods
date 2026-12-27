import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { CameraRig, cameraTuning } from './camera'

/** Minimal Input stand-in: one press of `view`, no look. */
function fakeInput(pressView: boolean) {
  let pressed = pressView
  return {
    consumePress: (a: string) => (a === 'view' && pressed ? ((pressed = false), true) : false),
    consumeLook: () => ({ x: 0, y: 0 }),
  }
}

describe('camera first person', () => {
  it('V moves the eye to head height and hides the body; V again restores', () => {
    const cam = new PerspectiveCamera(60, 1.6, 0.1, 100)
    const feet = new Vector3(2, 0, 3)
    let hidden = false
    const input = fakeInput(true)
    const rig = new CameraRig(cam, input as never, () => feet, () => null)
    rig.onBodyHidden = (h) => (hidden = h)
    for (let i = 0; i < 120; i++) rig.render(0, 1 / 60)
    expect(rig.firstPerson).toBe(true)
    expect(hidden).toBe(true)
    expect(cam.position.y).toBeCloseTo(cameraTuning.firstPerson.eyeHeight, 2)
    expect(Math.hypot(cam.position.x - feet.x, cam.position.z - feet.z)).toBeLessThan(0.3)
    rig.firstPerson = false
    for (let i = 0; i < 120; i++) rig.render(0, 1 / 60)
    expect(hidden).toBe(false)
    expect(Math.hypot(cam.position.x - feet.x, cam.position.z - feet.z)).toBeGreaterThan(2)
  })
})
