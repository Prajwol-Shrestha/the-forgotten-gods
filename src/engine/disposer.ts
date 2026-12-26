import { BufferGeometry, Material, Object3D, Texture } from 'three'

type Releasable = { dispose(): void } | (() => void)

/**
 * Owns everything a zone (or the runtime) allocates: GPU resources, listeners,
 * timers, audio, mixers. "Track as you allocate"; release everything with one call.
 * Architecture §22.1.
 */
export class Disposer {
  private readonly items: Array<() => void> = []
  private readonly controller = new AbortController()
  private closed = false

  /** Pass as `{ signal }` to addEventListener; aborted on dispose. */
  get signal(): AbortSignal {
    return this.controller.signal
  }

  get isDisposed(): boolean {
    return this.closed
  }

  track<T extends Releasable>(item: T): T {
    if (this.closed) throw new Error('Disposer: track() called after dispose()')
    this.items.push(typeof item === 'function' ? item : () => item.dispose())
    return item
  }

  /** Tracks geometries, materials and textures found under an object tree. */
  trackObject(root: Object3D): void {
    const seen = new Set<object>()
    const once = (r: { dispose(): void }) => {
      if (seen.has(r)) return
      seen.add(r)
      this.track(r)
    }
    root.traverse((o) => {
      const { geometry, material } = o as { geometry?: BufferGeometry; material?: Material | Material[] }
      if (geometry) once(geometry)
      if (!material) return
      const mats: Material[] = Array.isArray(material) ? material : [material]
      for (const m of mats) {
        once(m)
        for (const v of Object.values(m)) if (v instanceof Texture) once(v)
      }
    })
  }

  /** Releases in reverse allocation order. Returns how many items were released. */
  dispose(): number {
    if (this.closed) return 0
    this.closed = true
    this.controller.abort()
    const n = this.items.length
    for (let i = n - 1; i >= 0; i--) this.items[i]!()
    this.items.length = 0
    return n
  }
}
