/**
 * Audio engine v1 (architecture §15): buses and procedural placeholder sounds.
 * Everything is synthesised (noise + filters), so the greybox has sound without
 * asset downloads; recorded/licensed audio replaces these in the audio pass.
 *
 * The AudioContext is created on the first user gesture (browsers require it).
 */
export type Surface = 'snow' | 'wood' | 'stone' | 'ice'
export type Ambience = 'wind' | 'interior' | 'cave' | 'lake' | 'silence'
export const AMBIENCES: readonly Ambience[] = ['wind', 'interior', 'cave', 'lake', 'silence']

export const audioTuning = {
  volumes: { master: 0.8, ambience: 0.55, sfx: 0.7, music: 0.5 },
  crossfadeSeconds: 1.8,
}

/** Per-surface footstep recipe: band-pass centre (Hz), Q, decay (s), level, plus optional low thump. */
export const FOOTSTEPS: Record<Surface, { freq: number; q: number; decay: number; level: number; thump?: number }> = {
  snow: { freq: 900, q: 0.7, decay: 0.16, level: 0.5 },
  wood: { freq: 450, q: 1.2, decay: 0.09, level: 0.55, thump: 110 },
  stone: { freq: 2400, q: 1.5, decay: 0.05, level: 0.45, thump: 160 },
  ice: { freq: 3800, q: 3.0, decay: 0.07, level: 0.4 },
}

export class AudioEngine {
  private ctx: AudioContext | null = null
  private muffleFilter: BiquadFilterNode | null = null
  private master!: GainNode
  readonly buses = {} as Record<'ambience' | 'sfx' | 'music', GainNode>
  private noise!: AudioBuffer
  private layers = new Map<Ambience, GainNode>()
  private current: Ambience = 'silence'
  private dripTimer: ReturnType<typeof setTimeout> | null = null
  private creakTimer: ReturnType<typeof setTimeout> | null = null

  get started(): boolean {
    return this.ctx !== null
  }

  /** Call from a user gesture (click to begin). Safe to call repeatedly. */
  resume(): void {
    if (!this.ctx) this.build()
    void this.ctx!.resume()
  }

  setVolume(bus: 'master' | 'ambience' | 'sfx' | 'music', value: number): void {
    audioTuning.volumes[bus] = value
    if (!this.ctx) return
    ;(bus === 'master' ? this.master : this.buses[bus]).gain.setTargetAtTime(value, this.ctx.currentTime, 0.05)
  }

  /** 0 = clear, 1 = heavily muffled (strain, render-only). */
  setMuffle(amount: number): void {
    if (!this.ctx || !this.muffleFilter) return
    this.muffleFilter.frequency.setTargetAtTime(20000 * Math.pow(0.03, Math.min(1, Math.max(0, amount))), this.ctx.currentTime, 0.1)
  }

  /** Crossfades to an ambience bed. */
  setAmbience(name: Ambience): void {
    if (name === this.current) return
    this.current = name
    if (!this.ctx) return
    const now = this.ctx.currentTime
    const tc = audioTuning.crossfadeSeconds / 3
    for (const [layer, gain] of this.layers) gain.gain.setTargetAtTime(layer === name ? 1 : 0, now, tc)
  }

  get ambience(): Ambience {
    return this.current
  }

  /** One footstep on `surface`; `intensity` 0..1 (walk ≈ 0.6, run = 1). */
  footstep(surface: Surface, intensity = 0.7): void {
    const ctx = this.ctx
    if (!ctx) return
    const r = FOOTSTEPS[surface]
    const now = ctx.currentTime
    const vary = 0.85 + Math.random() * 0.3
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    src.playbackRate.value = vary
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = r.freq * vary
    band.Q.value = r.q
    const env = ctx.createGain()
    const peak = r.level * intensity
    env.gain.setValueAtTime(0, now)
    env.gain.linearRampToValueAtTime(peak, now + 0.008)
    env.gain.exponentialRampToValueAtTime(0.0001, now + r.decay * (0.8 + intensity * 0.4))
    src.connect(band).connect(env).connect(this.buses.sfx)
    src.start(now, Math.random() * 1.5)
    src.stop(now + r.decay * 1.4 + 0.02)
    if (r.thump) {
      const osc = ctx.createOscillator()
      osc.frequency.setValueAtTime(r.thump * vary, now)
      osc.frequency.exponentialRampToValueAtTime(r.thump * 0.5, now + 0.08)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.35 * intensity, now)
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.1)
      osc.connect(g).connect(this.buses.sfx)
      osc.start(now)
      osc.stop(now + 0.12)
    }
  }

  dispose(): void {
    if (this.dripTimer) clearTimeout(this.dripTimer)
    if (this.creakTimer) clearTimeout(this.creakTimer)
    void this.ctx?.close()
    this.ctx = null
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
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

    this.layers.set('wind', this.bed({ freq: 420, q: 0.5, level: 0.32, lfoRate: 0.07, lfoDepth: 260, gust: 0.45 }))
    this.layers.set('lake', this.bed({ freq: 300, q: 0.4, level: 0.26, lfoRate: 0.05, lfoDepth: 160, gust: 0.35 }))
    this.layers.set('interior', this.bed({ freq: 170, q: 0.6, level: 0.18, lfoRate: 0.03, lfoDepth: 40, gust: 0.15 }))
    this.layers.set('cave', this.bed({ freq: 120, q: 0.8, level: 0.2, lfoRate: 0.02, lfoDepth: 30, gust: 0.1 }))
    this.layers.set('silence', ctx.createGain())
    for (const [name, g] of this.layers) g.gain.value = name === this.current ? 1 : 0
    this.scheduleDrip()
    this.scheduleCreak()
  }

  /** Looping filtered noise with a slow LFO on the filter and gain (gusts). */
  private bed(o: { freq: number; q: number; level: number; lfoRate: number; lfoDepth: number; gust: number }): GainNode {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = o.freq
    filter.Q.value = o.q
    const level = ctx.createGain()
    level.gain.value = o.level
    const lfo = ctx.createOscillator()
    lfo.frequency.value = o.lfoRate
    const lfoToFreq = ctx.createGain()
    lfoToFreq.gain.value = o.lfoDepth
    const lfoToGain = ctx.createGain()
    lfoToGain.gain.value = o.level * o.gust
    lfo.connect(lfoToFreq).connect(filter.frequency)
    lfo.connect(lfoToGain).connect(level.gain)
    const layer = ctx.createGain()
    src.connect(filter).connect(level).connect(layer).connect(this.buses.ambience)
    src.start(0, Math.random() * 2)
    lfo.start()
    return layer
  }

  /** Cave drips: a short falling sine blip at random intervals, heard in the cave bed. */
  private scheduleDrip(): void {
    this.dripTimer = setTimeout(() => {
      const ctx = this.ctx
      if (!ctx) return
      const now = ctx.currentTime
      const osc = ctx.createOscillator()
      const f = 1400 + Math.random() * 900
      osc.frequency.setValueAtTime(f, now)
      osc.frequency.exponentialRampToValueAtTime(f * 0.45, now + 0.06)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.12, now)
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09)
      osc.connect(g).connect(this.layers.get('cave')!)
      osc.start(now)
      osc.stop(now + 0.1)
      this.scheduleDrip()
    }, 900 + Math.random() * 3500)
  }

  /** Lake ice creaks: low resonant noise sweeps, heard in the lake bed. */
  private scheduleCreak(): void {
    this.creakTimer = setTimeout(() => {
      const ctx = this.ctx
      if (!ctx) return
      const now = ctx.currentTime
      const src = ctx.createBufferSource()
      src.buffer = this.noise
      const band = ctx.createBiquadFilter()
      band.type = 'bandpass'
      band.Q.value = 18
      band.frequency.setValueAtTime(180 + Math.random() * 120, now)
      band.frequency.exponentialRampToValueAtTime(90, now + 0.9)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0, now)
      g.gain.linearRampToValueAtTime(0.9, now + 0.15)
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.0)
      src.connect(band).connect(g).connect(this.layers.get('lake')!)
      src.start(now, Math.random() * 1)
      src.stop(now + 1.05)
      this.scheduleCreak()
    }, 4000 + Math.random() * 7000)
  }
}
