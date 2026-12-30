import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { glbJson, nodesFromGltf } from '../engine/level'

/**
 * Asset budget report (roadmap Stage 3). PROVISIONAL (D-54 e): budgets are not final
 * until the reference device is confirmed (O-01). The zone triangle guard was raised
 * 150k -> 300k for the B3 photo-card forest after measuring it on the dev M1 Air; the
 * runtime draws far fewer per frame thanks to 48 m merge cells and frustum culling.
 * Revisit with the real reference device (and an impostor LOD for distant trees).
 */
const BUDGETS = {
  zone: { maxKB: 8 * 1024, maxRenderTriangles: 300_000 },
  character: { maxKB: 1536, maxTriangles: 20_000 },
  // Mission 2 adds the Kethven zone and four villagers (~+7–8 MB); design Q6 raises the
  // total guard only, per-asset caps stay as they are.
  totalKB: 48 * 1024,
}

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? files(p) : [p]
  })
}

function triangles(path: string, includeCollision: boolean): number {
  const b = readFileSync(path)
  const nodes = nodesFromGltf(glbJson(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer))
  return nodes.filter((n) => includeCollision || !n.name.startsWith('COL_')).reduce((s, n) => s + n.triangles, 0)
}

describe('asset budgets', () => {
  const all = files('public/assets')
  const rows = all.map((p) => {
    const kb = Math.round(statSync(p).size / 1024)
    const kind = p.includes('/zones/') ? 'zone' : p.includes('/characters/') && p.endsWith('.glb') ? 'character' : 'other'
    const tris = p.endsWith('.glb') ? triangles(p, false) : 0
    return { file: p.replace('public/', ''), kind, kb, triangles: tris }
  })
  console.table(rows)

  it('total size', () => {
    expect(rows.reduce((s, r) => s + r.kb, 0)).toBeLessThanOrEqual(BUDGETS.totalKB)
  })
  for (const r of rows.filter((r) => r.kind !== 'other')) {
    it(`${r.file} within ${r.kind} budget`, () => {
      if (r.kind === 'zone') {
        expect(r.kb).toBeLessThanOrEqual(BUDGETS.zone.maxKB)
        expect(r.triangles).toBeLessThanOrEqual(BUDGETS.zone.maxRenderTriangles)
      } else {
        expect(r.kb).toBeLessThanOrEqual(BUDGETS.character.maxKB)
        expect(r.triangles).toBeLessThanOrEqual(BUDGETS.character.maxTriangles)
      }
    })
  }
})

describe('zone vertex colours', () => {
  // Blender's exporter writes a blank COLOR_0 unless export_all_vertex_colors=False; three
  // then reads the blank set and painted paths / foliage occlusion vanish (both export paths).
  it('every primitive has at most one colour set', () => {
    for (const f of files('public/assets/zones').filter((p) => p.endsWith('.glb'))) {
      const b = readFileSync(f)
      const json = glbJson(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer) as {
        meshes?: { primitives: { attributes: Record<string, number> }[] }[]
      }
      for (const m of json.meshes ?? [])
        for (const p of m.primitives)
          expect(Object.keys(p.attributes).filter((a) => a.startsWith('COLOR_')).length, f).toBeLessThanOrEqual(1)
    }
  })
})
