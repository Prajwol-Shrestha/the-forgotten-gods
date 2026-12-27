import { describe, expect, it } from 'vitest'
import { facts as registry } from '../content/facts'
import saveStage5 from './__fixtures__/save-stage5.json?raw'
import { Facts } from './facts'
import { loadSave } from './save'
import { saveSchema } from './session'

/**
 * Save compatibility (roadmap Stage 9): saves frozen from earlier builds must keep
 * loading with the real game schema. Never regenerate these fixtures; add new ones.
 */
describe('save compatibility', () => {
  it('a Stage 5 save loads in the current game; later facts take their defaults', () => {
    const r = loadSave(saveStage5, saveSchema)
    if (!r.ok) throw new Error(r.message)
    expect(r.warnings).toEqual([])
    const f = new Facts(registry)
    f.restore(r.envelope.data.facts)
    expect(f.get('conclusion.someone_missing')).toBe(true)
    expect(f.get('board.failed')).toBe(2)
    expect(f.get('trust.widow')).toBe(0)
    expect(f.get('ending')).toBe('')
  })
})
