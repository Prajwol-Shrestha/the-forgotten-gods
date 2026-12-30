/**
 * Asset pipeline v1:  npm run assets
 *
 *   1. Blender (headless) rebuilds generated sources into asset-src/exports/
 *      (skipped with a note if Blender isn't installed; set BLENDER to override the path).
 *   2. glTF-Transform writes runtime files into public/assets/:
 *      - zones: dedup only (lossless). Not quantized: the runtime merges static
 *        meshes and bakes transforms, which quantized vertices can't hold.
 *      - characters: dedup + meshopt compression (quantized; decoded by three's MeshoptDecoder).
 *
 * KTX2 textures: not yet; textures are currently plain JPEG/PNG (the traveller GLB embeds
 * its 512 px fabric maps). Add KTX2 compression when the full art pass arrives.
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const BLENDER = process.env.BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender'
const EXPORTS = 'asset-src/exports'

const ASSETS = [
  { source: `${EXPORTS}/village.glb`, out: 'public/assets/zones/village.glb', kind: 'zone' },
  { source: `${EXPORTS}/kethven.glb`, out: 'public/assets/zones/kethven.glb', kind: 'zone' },
  { source: `${EXPORTS}/sanctuary.glb`, out: 'public/assets/zones/sanctuary.glb', kind: 'zone' },
  { source: `${EXPORTS}/test_course.glb`, out: 'public/assets/zones/test_course.glb', kind: 'zone' },
  { source: `${EXPORTS}/traveller.glb`, out: 'public/assets/characters/traveller.glb', kind: 'character' },
  // Villagers (tools/build_characters.py; run separately, it needs MPFB).
  ...readdirSync(EXPORTS)
    .filter((f) => /^npc_.*\.glb$/.test(f))
    .map((f) => ({ source: `${EXPORTS}/${f}`, out: `public/assets/characters/${f}`, kind: 'character' })),
]

function blender(script, ...args) {
  execFileSync(BLENDER, ['-b', '--factory-startup', '--python', script, '--', ...args], { stdio: ['ignore', 'ignore', 'inherit'] })
}

if (existsSync(BLENDER)) {
  console.log('blender: building zones + broken fixture')
  blender('tools/build_test_course.py', EXPORTS)
  blender('tools/build_village.py', EXPORTS)
  blender('tools/build_kethven.py', EXPORTS)
  console.log('blender: baking the widow house lightmap (Cycles, ~30 s)')
  execFileSync(BLENDER, ['-b', 'asset-src/levels/village.blend', '--python', 'tools/bake_lightmap.py', '--', EXPORTS], { stdio: ['ignore', 'ignore', 'inherit'] })
  blender('tools/build_sanctuary.py', EXPORTS)
  blender('tools/build_test_course.py', '.', '--broken', 'src/engine/__fixtures__/broken_zone.glb')
} else {
  console.log(`blender: not found at ${BLENDER}; using committed exports`)
}

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })

// Baked lightmaps: copied as-is (PNG; KTX2 later with textures in general).
mkdirSync('public/assets/lightmaps', { recursive: true })
for (const f of readdirSync(`${EXPORTS}/lightmaps`)) copyFileSync(`${EXPORTS}/lightmaps/${f}`, `public/assets/lightmaps/${f}`)

const kb = (path) => (statSync(path).size / 1024).toFixed(0)
for (const a of ASSETS) {
  const doc = await io.read(a.source)
  const transforms = a.kind === 'character' ? [dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' })] : [dedup()]
  await doc.transform(...transforms)
  mkdirSync(a.out.slice(0, a.out.lastIndexOf('/')), { recursive: true })
  await io.write(a.out, doc)
  console.log(`${a.kind.padEnd(9)} ${a.source} (${kb(a.source)} kB) -> ${a.out} (${kb(a.out)} kB)`)
}
