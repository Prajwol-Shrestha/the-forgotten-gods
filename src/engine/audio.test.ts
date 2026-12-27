import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { allAudioFiles } from '../content/audio'
import { ShuffleBag } from './audio'
import { musicFor } from '../game/audioSystem'

const ROOT = join(__dirname, '../../public/assets/audio')

describe('audio', () => {
  it('shuffle bag: every variant once per round, never the same twice in a row', () => {
    for (let seed = 1; seed < 40; seed++) {
      let s = seed
      const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647)
      const bag = new ShuffleBag(5, rand)
      const picks = Array.from({ length: 50 }, () => bag.next())
      for (let i = 1; i < picks.length; i++) expect(picks[i]).not.toBe(picks[i - 1])
      for (let r = 0; r < 10; r++) expect(new Set(picks.slice(r * 5, r * 5 + 5)).size).toBe(5)
    }
    expect(new ShuffleBag(1).next()).toBe(0)
  })

  it('music cues: tension wins, sanctuary has its own cue', () => {
    expect(musicFor('village', false)).toBe('explore')
    expect(musicFor('sanctuary', false)).toBe('sanctuary')
    expect(musicFor('village', true)).toBe('tension')
  })

  it('every manifest file ships and is credited', () => {
    const credits = readFileSync(join(ROOT, 'CREDITS.md'), 'utf8')
    for (const f of allAudioFiles()) {
      expect(existsSync(join(ROOT, f)), f).toBe(true)
      const stem = f.replace(/_\d\d\.mp3$/, '').replace(/\.mp3$/, '')
      expect(credits.includes(stem), `credit for ${f}`).toBe(true)
    }
  })
})
