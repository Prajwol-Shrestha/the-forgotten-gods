/**
 * Audio engine v2 (D-56): native Web Audio, sourced recordings only.
 *
 * - Buses: master → (muffle low-pass) → out; ambience, sfx, music feed master.
 * - Short sounds (footsteps, foley, combat, UI): decoded AudioBuffers, cached,
 *   variants drawn from a shuffle bag (no immediate repeats) with pitch/gain jitter.
 * - Long loops (ambience beds, music): streamed through <audio> elements, so a
 *   75 s stereo bed costs a few hundred kB instead of ~26 MB decoded. Beds loop
 *   by crossfading two elements, which is gapless whatever the codec's padding.
 * - Spatial loops (hearths): decoded buffer → PannerNode (inverse distance), the
 *   listener follows the camera.
 * - The AudioContext starts on the first user gesture (autoplay policy).
 */
import { AMBIENCE_LAYERS, EMITTERS, MUSIC, SOUNDS, type MusicId, type SoundId } from '../content/audio'

export type Surface = 'snow' | 'wood' | 'stone' | 'ice'
export type Ambience = 'wind' | 'interior' | 'cave' | 'lake' | 'silence'
export const AMBIENCES: readonly Ambience[] = ['wind', 'interior', 'cave', 'lake', 'silence']
export type BusName = 'master' | 'ambience' | 'sfx' | 'music'

export const audioTuning = {
  volumes: { master: 0.8, ambience: 0.6, sfx: 0.75, music: 0.45 } as Record<BusName, number>,
  crossfadeSeconds: 2.5,
  /** Seconds of overlap when a streamed bed wraps around. */
  loopOverlap: 2,
  musicFade: 4,
  /** Ambience and music level while someone is speaking (dialogue). */
  duckLevel: 0.45,
}

const BASE = `${import.meta.env.BASE_URL}assets/audio/`

/** Picks indices 0..n-1 in shuffled rounds, never the same index twice in a row. */
export class ShuffleBag {
  private bag: number[] = []
  private last = -1
  constructor(
    private readonly n: number,
    private readonly random: () => number = Math.random,
  ) {}
  next(): number {
    if (this.n <= 1) return 0
    if (!this.bag.length) {
      this.bag = Array.from({ length: this.n }, (_, i) => i)
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1))
        ;[this.bag[i], this.bag[j]] = [this.bag[j]!, this.bag[i]!]
      }
      // pop() takes from the end: don't let a new round start with the last pick.
      if (this.bag[this.bag.length - 1] === this.last) this.bag.unshift(this.bag.pop()!)
    }
    return (this.last = this.bag.pop()!)
  }
}

/** A streamed loop: two <audio> elements crossfading at the wrap point. */
class StreamLoop {
  private readonly els: HTMLAudioElement[]
  private readonly gains: GainNode[]
  private readonly sources: MediaElementAudioSourceNode[]
  readonly out: GainNode
  private active = 0
  private wrapping = false
  private wrapTimer: ReturnType<typeof setTimeout> | null = null

  constructor(
    private readonly ctx: AudioContext,
    file: string,
    dest: AudioNode,
    readonly loop = true,
  ) {
    this.out = ctx.createGain()
    this.out.gain.value = 0
    this.out.connect(dest)
    this.els = [0, 1].map(() => {
      const el = new Audio(BASE + file)
      el.preload = 'auto'
      return el
    })
    this.gains = this.els.map(() => ctx.createGain())
    this.sources = this.els.map((el, i) => {
      const src = ctx.createMediaElementSource(el)
      src.connect(this.gains[i]!).connect(this.out)
      return src
    })
  }

  get ended(): boolean {
    return this.els.every((e) => e.paused)
  }

  start(randomOffset = true): void {
    const el = this.els[this.active]!
    this.gains[this.active]!.gain.value = 1
    const begin = () => {
      if (randomOffset && Number.isFinite(el.duration)) el.currentTime = Math.random() * Math.max(0, el.duration - 10)
      void el.play().catch(() => {})
    }
    if (el.readyState >= 1) begin()
    else el.addEventListener('loadedmetadata', begin, { once: true })
  }

  fade(to: number, seconds: number): void {
    const g = this.out.gain
    g.cancelScheduledValues(this.ctx.currentTime)
    g.setTargetAtTime(to, this.ctx.currentTime, Math.max(0.01, seconds / 3))
  }

  /** Call a few times a second: handles the crossfaded wrap. */
  tick(): void {
    if (!this.loop || this.wrapping) return
    const el = this.els[this.active]!
    if (el.paused || !Number.isFinite(el.duration)) return
    const ov = audioTuning.loopOverlap
    if (el.duration - el.currentTime > ov) return
    this.wrapping = true
    const prev = this.active
    const next = 1 - prev
    const now = this.ctx.currentTime
    const nel = this.els[next]!
    nel.currentTime = 0
    void nel.play().catch(() => {})
    this.gains[next]!.gain.setValueAtTime(0, now)
    this.gains[next]!.gain.linearRampToValueAtTime(1, now + ov)
    this.gains[prev]!.gain.setValueAtTime(1, now)
    this.gains[prev]!.gain.linearRampToValueAtTime(0, now + ov)
    this.active = next
    this.wrapTimer = setTimeout(() => {
      this.els[prev]!.pause()
      this.wrapping = false
    }, ov * 1000 + 100)
  }

  dispose(): void {
    if (this.wrapTimer) clearTimeout(this.wrapTimer)
    for (const el of this.els) el.pause()
    for (const s of this.sources) s.disconnect()
    this.out.disconnect()
    for (const el of this.els) {
      el.removeAttribute('src')
      el.load()
    }
  }
}

export interface Emitter {
  setPosition(x: number, y: number, z: number): void
  stop(): void
}

interface EmitterNode {
  src: AudioBufferSourceNode
  panner: PannerNode
}

export class AudioEngine {
  private ctx: AudioContext | null = null
  private muffleFilter: BiquadFilterNode | null = null
  private master!: GainNode
  readonly buses = {} as Record<'ambience' | 'sfx' | 'music', GainNode>
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>()
  private readonly bags = new Map<SoundId, ShuffleBag>()
  private readonly beds = new Map<Ambience, StreamLoop[]>()
  private current: Ambience = 'silence'
  private music: { id: MusicId; loop: StreamLoop; started: boolean } | null = null
  private musicWanted: MusicId | null = null
  private musicRestUntil = 0
  private readonly emitters = new Set<EmitterNode>()
  private tickTimer: ReturnType<typeof setInterval> | null = null
  private ducked = false

  get started(): boolean {
    return this.ctx !== null
  }

  get ambience(): Ambience {
    return this.current
  }

  /** Number of live spatial loops (leak checks). */
  get emitterCount(): number {
    return this.emitters.size
  }

  /** Call from a user gesture. Safe to call repeatedly. */
  resume(): void {
    if (!this.ctx) this.build()
    void this.ctx!.resume()
  }

  setVolume(bus: BusName, value: number): void {
    audioTuning.volumes[bus] = value
    if (!this.ctx) return
    const duck = this.ducked && (bus === 'ambience' || bus === 'music') ? audioTuning.duckLevel : 1
    ;(bus === 'master' ? this.master : this.buses[bus]).gain.setTargetAtTime(value * duck, this.ctx.currentTime, bus === 'master' ? 0.05 : 0.4)
  }

  /** Lowers ambience and music under dialogue (smoothly, ~1 s). */
  setDuck(on: boolean): void {
    if (on === this.ducked) return
    this.ducked = on
    this.setVolume('ambience', audioTuning.volumes.ambience)
    this.setVolume('music', audioTuning.volumes.music)
  }

  /** 0 = clear, 1 = heavily muffled (Echo strain, render-only). */
  setMuffle(amount: number): void {
    if (!this.ctx || !this.muffleFilter) return
    this.muffleFilter.frequency.setTargetAtTime(20000 * Math.pow(0.03, Math.min(1, Math.max(0, amount))), this.ctx.currentTime, 0.1)
  }

  /** Crossfades to an ambience's layers (streams start on demand, are released when faded out). */
  setAmbience(name: Ambience): void {
    if (name === this.current && this.beds.has(name)) return
    this.current = name
    const ctx = this.ctx
    if (!ctx) return
    const xf = audioTuning.crossfadeSeconds
    for (const [amb, loops] of this.beds) {
      if (amb === name) continue
      for (const l of loops) l.fade(0, xf)
      setTimeout(() => {
        if (this.current !== amb && this.beds.get(amb) === loops) {
          for (const l of loops) l.dispose()
          this.beds.delete(amb)
        }
      }, xf * 1000 + 500)
    }
    const existing = this.beds.get(name)
    if (existing) {
      existing.forEach((l, i) => l.fade(AMBIENCE_LAYERS[name][i]!.volume, xf))
      return
    }
    const loops = AMBIENCE_LAYERS[name].map((layer) => {
      const l = new StreamLoop(ctx, layer.file, this.buses.ambience)
      l.start()
      l.fade(layer.volume, xf)
      return l
    })
    this.beds.set(name, loops)
  }

  /** Requests a music cue (null = none). Cues fade in/out and rest between plays. */
  setMusic(id: MusicId | null): void {
    if (id === this.musicWanted) return
    this.musicWanted = id
    this.musicRestUntil = 0
    if (this.music && this.music.id !== id) this.endMusic()
  }

  get musicCue(): MusicId | null {
    return this.musicWanted
  }

  /** One-shot sound (gain-scaled). Silent until loaded or before resume(). */
  play(id: SoundId, gain = 1): void {
    const ctx = this.ctx
    if (!ctx) return
    const def: { files: readonly string[]; volume: number; pitch?: number } = SOUNDS[id]
    let bag = this.bags.get(id)
    if (!bag) this.bags.set(id, (bag = new ShuffleBag(def.files.length)))
    const file = def.files[bag.next()]!
    void this.buffer(file).then((buf) => {
      if (!buf || this.ctx !== ctx) return
      const src = ctx.createBufferSource()
      src.buffer = buf
      src.playbackRate.value = 1 + (Math.random() * 2 - 1) * (def.pitch ?? 0)
      const g = ctx.createGain()
      g.gain.value = def.volume * gain * (0.9 + Math.random() * 0.2)
      src.connect(g).connect(this.buses.sfx)
      src.onended = () => g.disconnect()
      src.start()
    })
  }

  /** A looping positional sound; stop() it when its zone unloads. */
  emitter(kind: keyof typeof EMITTERS, x: number, y: number, z: number): Emitter {
    const def = EMITTERS[kind]
    const ctx = this.ctx
    const pos = { x, y, z }
    let node: EmitterNode | null = null
    let stopped = false
    if (ctx) {
      void this.buffer(def.file).then((buf) => {
        if (!buf || stopped || this.ctx !== ctx) return
        const src = ctx.createBufferSource()
        src.buffer = buf
        src.loop = true
        const panner = ctx.createPanner()
        panner.panningModel = 'equalpower'
        panner.distanceModel = 'inverse'
        panner.refDistance = def.refDistance
        panner.maxDistance = def.maxDistance
        panner.rolloffFactor = 1.3
        panner.positionX.value = pos.x
        panner.positionY.value = pos.y
        panner.positionZ.value = pos.z
        const gain = ctx.createGain()
        gain.gain.setValueAtTime(0, ctx.currentTime)
        gain.gain.linearRampToValueAtTime(def.volume, ctx.currentTime + 1.5)
        src.connect(gain).connect(panner).connect(this.buses.ambience)
        src.start(0, Math.random() * buf.duration)
        node = { src, panner }
        this.emitters.add(node)
      })
    }
    return {
      setPosition: (nx, ny, nz) => {
        pos.x = nx
        pos.y = ny
        pos.z = nz
        if (!node) return
        node.panner.positionX.value = nx
        node.panner.positionY.value = ny
        node.panner.positionZ.value = nz
      },
      stop: () => {
        stopped = true
        if (!node) return
        node.src.stop()
        node.src.disconnect()
        node.panner.disconnect()
        this.emitters.delete(node)
        node = null
      },
    }
  }

  /** Listener pose from the camera (position + forward). */
  setListener(px: number, py: number, pz: number, fx: number, fy: number, fz: number): void {
    const l = this.ctx?.listener
    if (!l) return
    if (l.positionX) {
      l.positionX.value = px
      l.positionY.value = py
      l.positionZ.value = pz
      l.forwardX.value = fx
      l.forwardY.value = fy
      l.forwardZ.value = fz
      l.upX.value = 0
      l.upY.value = 1
      l.upZ.value = 0
    } else {
      l.setPosition(px, py, pz)
      l.setOrientation(fx, fy, fz, 0, 1, 0)
    }
  }

  dispose(): void {
    if (this.tickTimer) clearInterval(this.tickTimer)
    for (const loops of this.beds.values()) loops.forEach((l) => l.dispose())
    this.beds.clear()
    this.music?.loop.dispose()
    this.music = null
    for (const e of this.emitters) e.src.stop()
    this.emitters.clear()
    void this.ctx?.close()
    this.ctx = null
  }

  private buffer(file: string): Promise<AudioBuffer | null> {
    let p = this.buffers.get(file)
    if (!p) {
      const ctx = this.ctx!
      p = fetch(BASE + file)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status} ${file}`))))
        .then((data) => ctx.decodeAudioData(data))
        .catch((err: unknown) => {
          console.warn('[aethra] audio failed', file, err)
          return null
        })
      this.buffers.set(file, p)
    }
    return p
  }

  private endMusic(): void {
    const m = this.music
    if (!m) return
    this.music = null
    m.loop.fade(0, audioTuning.musicFade)
    setTimeout(() => m.loop.dispose(), audioTuning.musicFade * 1000 + 500)
  }

  /** 4 Hz housekeeping: bed wraps, music cue lifecycle. */
  private tick(): void {
    const ctx = this.ctx
    if (!ctx) return
    for (const loops of this.beds.values()) for (const l of loops) l.tick()
    this.music?.loop.tick()
    if (this.music && !this.music.loop.loop && this.music.loop.ended && this.music.started) {
      const [a, b] = MUSIC[this.music.id].restSeconds
      this.musicRestUntil = ctx.currentTime + a + Math.random() * (b - a)
      this.music.loop.dispose()
      this.music = null
    }
    const want = this.musicWanted
    if (!this.music && want && ctx.currentTime >= this.musicRestUntil) {
      const def = MUSIC[want]
      const loop = new StreamLoop(ctx, def.file, this.buses.music, def.restSeconds[1] === 0)
      loop.start(false)
      loop.fade(def.volume, audioTuning.musicFade)
      const m = { id: want, loop, started: false }
      this.music = m
      // `ended` is true before playback begins; only count it once the cue is audible.
      setTimeout(() => (m.started = true), 3000)
    }
  }

  private build(): void {
    const ctx = (this.ctx = new AudioContext())
    const v = audioTuning.volumes
    this.master = ctx.createGain()
    this.master.gain.value = v.master
    this.muffleFilter = ctx.createBiquadFilter()
    this.muffleFilter.type = 'lowpass'
    this.muffleFilter.frequency.value = 20000
    this.master.connect(this.muffleFilter).connect(ctx.destination)
    for (const bus of ['ambience', 'sfx', 'music'] as const) {
      const g = ctx.createGain()
      g.gain.value = v[bus]
      g.connect(this.master)
      this.buses[bus] = g
    }
    this.preload()
    this.setAmbience(this.current)
    this.tickTimer = setInterval(() => this.tick(), 250)
  }

  /** Decodes and caches every short sound so the first footstep isn't late. */
  private preload(): void {
    for (const def of Object.values(SOUNDS)) for (const f of def.files) void this.buffer(f)
  }
}
