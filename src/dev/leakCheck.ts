import type { AssetCache } from '../engine/assets'
import type { Game } from '../game/runtime'
import type { Session } from '../game/session'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Stage 3 gate (§22.1): re-enter the zone `rounds` times and compare GPU
 * resources, scene graph, event subscriptions and cache refs before/after.
 * Old zone roots are held weakly; after allocation pressure we count how many
 * the garbage collector reclaimed (best effort: the browser decides when).
 */
export async function leakCheck(game: Game, session: Session, assets: AssetCache, rounds = 5) {
  const heap = () => (performance as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize
  const snap = () => {
    const info = game.renderer.info
    return {
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs?.length ?? 0,
      sceneChildren: game.scene.children.length,
      eventHandlers: session.events.size,
      cache: JSON.stringify(assets.stats()),
    }
  }
  const zoneId = game.zone?.id
  if (!zoneId) throw new Error('leakCheck: no zone loaded')
  // Warm-up round: shader variants (e.g. shadow depth) compile lazily on first use
  // and would otherwise look like growth.
  await session.enter(zoneId as Parameters<Session['enter']>[0])
  await sleep(300)
  const before = snap()
  const heapBefore = heap()
  const roots: WeakRef<object>[] = []
  for (let i = 0; i < rounds; i++) {
    if (game.zone) roots.push(new WeakRef(game.zone.root))
    await session.enter(zoneId as Parameters<Session['enter']>[0])
  }
  await sleep(300)
  const after = snap()
  // Encourage a collection; there is no forced GC in a normal page.
  for (let i = 0; i < 30; i++) {
    void new Array(500_000).fill(i)
    await sleep(100)
  }
  const reclaimed = roots.filter((r) => r.deref() === undefined).length
  const heapAfter = heap()
  const same = (Object.keys(before) as (keyof typeof before)[]).filter((k) => before[k] !== after[k])
  return {
    pass: same.length === 0,
    changed: same,
    before,
    after,
    oldZoneRootsReclaimed: `${reclaimed}/${roots.length}`,
    heapMB: heapBefore && heapAfter ? `${(heapBefore / 1048576).toFixed(1)} → ${(heapAfter / 1048576).toFixed(1)}` : 'n/a',
  }
}
