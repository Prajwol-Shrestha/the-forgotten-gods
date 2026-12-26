import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { Disposer } from './disposer'

/** The one GLTFLoader setup: meshopt-compressed assets (npm run assets) decode here. */
export function createGltfLoader(): GLTFLoader {
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
}

/**
 * Reference-counted GLB cache (architecture §22.1). acquire() loads once and
 * shares; release() frees the GPU resources when the last user lets go.
 * ponytail: one live instance per GLB (a zone scene can't be in two places);
 * clone per user when a GLB is placed more than once.
 */
export class AssetCache {
  private readonly entries = new Map<string, { promise: Promise<GLTF>; refs: number; disposer: Disposer }>()
  private readonly versions = new Map<string, number>()

  constructor(private readonly loader = createGltfLoader()) {}

  acquire(url: string): Promise<GLTF> {
    let entry = this.entries.get(url)
    if (!entry) {
      const disposer = new Disposer()
      const version = this.versions.get(url)
      const promise = this.loader.loadAsync(version ? `${url}?v=${version}` : url).then((gltf) => {
        disposer.trackObject(gltf.scene)
        return gltf
      })
      const created = { promise, refs: 0, disposer }
      entry = created
      this.entries.set(url, created)
      // A failed load must not stay cached, or a retry would fail forever.
      promise.catch(() => {
        if (this.entries.get(url) === created) this.entries.delete(url)
      })
    }
    entry.refs++
    return entry.promise
  }

  release(url: string): void {
    const entry = this.entries.get(url)
    if (!entry || --entry.refs > 0) return
    this.entries.delete(url)
    entry.promise.then(
      () => entry.disposer.dispose(),
      () => {},
    )
  }

  /** Dev live reload: the next load of `url` (after its last release) fetches a fresh copy. */
  invalidate(url: string): void {
    this.versions.set(url, Date.now())
  }

  /** Cached URLs and their reference counts (leak checks, dev overlay). */
  stats(): Record<string, number> {
    return Object.fromEntries([...this.entries].map(([url, e]) => [url, e.refs]))
  }
}
