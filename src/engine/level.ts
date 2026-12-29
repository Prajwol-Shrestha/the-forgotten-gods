import { AMBIENCES } from './audio'
/**
 * Level validation (architecture §4.4). Pure: runs on the glTF JSON node list
 * (original Blender names + custom-property extras), so the browser (from
 * GLTFLoader's parser.json) and CI (from the .glb file) share one validator.
 */

export const PREFIXES = ['COL', 'INT', 'TRIG', 'ECHO', 'NPC', 'SPAWN', 'WP', 'CAM', 'LIGHT'] as const
export type Prefix = (typeof PREFIXES)[number]
export const SURFACES = ['snow', 'wood', 'stone', 'ice'] as const
/** Camera profiles a CAM_ volume may request (camera.ts). */
export const CAMERA_PROFILES = ['interior', 'exterior'] as const
const HOOK = /^(COL|INT|TRIG|ECHO|NPC|SPAWN|WP|CAM|LIGHT)_[a-z0-9_]+$/
/** Per-mesh collision budget (triangles). */
export const COLLISION_TRIANGLE_BUDGET = 20000

export interface LevelNode {
  /** Name exactly as exported from Blender. */
  name: string
  isMesh: boolean
  triangles: number
  hasMaterial: boolean
  extras: Record<string, unknown>
}

export interface LevelContent {
  /** Interactable ids defined in content (`INT_<id>`). */
  interactables: readonly string[]
  /** Declared fact keys (for `VARIANT=` checks). */
  facts: readonly string[]
  /** Known zone ids (for `TRIG_` with `zone = <id>`); unchecked if omitted. */
  zones?: readonly string[]
}

export type Severity = 'error' | 'warning'

export interface LevelIssue {
  severity: Severity
  zone: string
  object: string
  rule: string
  expected: string
  found: string
  suggestion?: string
}

export interface ParsedHook {
  prefix: Prefix
  id: string
  node: LevelNode
}

/** Reads the JSON chunk of a binary glTF (.glb). Works in the browser and Node. */
export function glbJson(buffer: ArrayBuffer): Parameters<typeof nodesFromGltf>[0] {
  const view = new DataView(buffer)
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error('not a .glb file')
  const length = view.getUint32(12, true)
  if (view.getUint32(16, true) !== 0x4e4f534a) throw new Error('.glb has no JSON chunk')
  return JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, length)))
}

/** Extracts nodes from glTF JSON (`{ nodes, meshes, accessors }`). */
export function nodesFromGltf(json: {
  nodes?: Array<{ name?: string; mesh?: number; extras?: Record<string, unknown> }>
  meshes?: Array<{ primitives: Array<{ indices?: number; attributes: Record<string, number>; material?: number }> }>
  accessors?: Array<{ count: number }>
}): LevelNode[] {
  return (json.nodes ?? []).map((n) => {
    const mesh = n.mesh !== undefined ? json.meshes?.[n.mesh] : undefined
    let triangles = 0
    let hasMaterial = false
    for (const p of mesh?.primitives ?? []) {
      const acc = json.accessors?.[p.indices ?? p.attributes.POSITION ?? -1]
      triangles += Math.floor((acc?.count ?? 0) / 3)
      if (p.material !== undefined) hasMaterial = true
    }
    return { name: n.name ?? '', isMesh: mesh !== undefined, triangles, hasMaterial, extras: n.extras ?? {} }
  })
}

export function validateLevel(zone: string, nodes: LevelNode[], content: LevelContent): { issues: LevelIssue[]; hooks: ParsedHook[] } {
  const issues: LevelIssue[] = []
  const hooks: ParsedHook[] = []
  const issue = (severity: Severity, object: string, rule: string, expected: string, found: string, suggestion?: string) =>
    issues.push({ severity, zone, object, rule, expected, found, ...(suggestion ? { suggestion } : {}) })

  const seen = new Map<string, number>()
  for (const node of nodes) {
    const name = node.name
    const blenderDup = /^(.*)\.\d{3}$/.exec(name)
    const base = blenderDup ? blenderDup[1]! : name
    const head = base.split(/[_\-.\s]/)[0] ?? ''

    if (HOOK.test(base)) {
      if (blenderDup) issue('error', name, 'unique-id', 'one object per id', `Blender duplicate suffix "${name.slice(base.length)}"`, `rename to a unique id, e.g. ${base}_2`)
      seen.set(base, (seen.get(base) ?? 0) + 1)
      const prefix = head as Prefix
      hooks.push({ prefix, id: base.slice(prefix.length + 1), node })
      continue
    }
    // Exact prefix but bad id grammar (uppercase, dashes…).
    if ((PREFIXES as readonly string[]).includes(head) && base.length > head.length) {
      issue('error', name, 'name-grammar', `${head}_ followed by lowercase letters, digits, _`, name, `${head}_${base.slice(head.length + 1).toLowerCase().replace(/[^a-z0-9_]/g, '_')}`)
      continue
    }
    const near = nearPrefix(head)
    if (near) issue('error', name, 'near-miss-prefix', `one of ${PREFIXES.map((p) => p + '_').join(' ')}`, name, `did you mean ${near}_?`)
  }
  for (const [id, n] of seen) if (n > 1) issue('error', id, 'unique-id', 'unique id per zone', `${n} objects named ${id}`)

  const byPrefix = (p: Prefix) => hooks.filter((h) => h.prefix === p)

  // Required anchors.
  const spawns = byPrefix('SPAWN')
  if (!spawns.some((s) => s.id === 'default')) issue('error', zone, 'required-anchor', 'SPAWN_default', spawns.length ? spawns.map((s) => `SPAWN_${s.id}`).join(', ') : 'no SPAWN_ objects')

  // Collision sanity + metadata.
  const cols = byPrefix('COL')
  if (cols.length === 0) issue('error', zone, 'collision', 'at least one COL_ mesh', 'none')
  for (const c of cols) {
    const n = `COL_${c.id}`
    if (!c.node.isMesh) issue('error', n, 'collision', 'a mesh', 'an empty')
    if (c.node.triangles > COLLISION_TRIANGLE_BUDGET) issue('warning', n, 'collision-budget', `≤ ${COLLISION_TRIANGLE_BUDGET} triangles`, `${c.node.triangles}`)
    const s = c.node.extras.surface
    if (!(SURFACES as readonly unknown[]).includes(s)) issue('error', n, 'metadata', `surface = ${SURFACES.join('|')}`, s === undefined ? 'missing' : JSON.stringify(s))
  }

  for (const t of byPrefix('TRIG')) {
    if (!t.node.isMesh && !Array.isArray(t.node.extras.size)) issue('error', `TRIG_${t.id}`, 'metadata', 'a box mesh, or size = [x, y, z]', 'empty without size')
    const spawn = t.node.extras.spawn
    const amb = t.node.extras.ambience
    if (amb !== undefined && !(AMBIENCES as readonly unknown[]).includes(amb)) {
      issue('error', `TRIG_${t.id}`, 'metadata', `ambience = ${AMBIENCES.join('|')}`, JSON.stringify(amb), closest(String(amb), AMBIENCES))
    }
    const target = t.node.extras.zone
    if (target !== undefined && content.zones && !content.zones.includes(String(target))) {
      issue('error', `TRIG_${t.id}`, 'metadata', `zone = ${content.zones.join('|')}`, JSON.stringify(target), closest(String(target), [...content.zones]))
    }
    if (typeof spawn === 'string' && t.node.extras.zone === undefined && !spawns.some((s) => s.id === spawn)) {
      issue('error', `TRIG_${t.id}`, 'required-anchor', `SPAWN_${spawn} in this zone`, 'missing', closest(spawn, spawns.map((s) => s.id)))
    }
  }

  const wps = new Set(byPrefix('WP').map((w) => w.id))
  for (const w of byPrefix('WP')) {
    const links = typeof w.node.extras.links === 'string' ? w.node.extras.links.split(',').map((s) => s.trim()).filter(Boolean) : []
    for (const l of links) if (!wps.has(l)) issue('error', `WP_${w.id}`, 'metadata', `links to existing WP_ ids`, `WP_${l} missing`, closest(l, [...wps]))
  }

  // CAM_: an empty is an anchor (dialogue/inspect framing); a mesh is a camera volume and needs a profile.
  for (const c of byPrefix('CAM')) {
    const profile = c.node.extras.profile
    if (c.node.isMesh && !(CAMERA_PROFILES as readonly unknown[]).includes(profile)) {
      issue('error', `CAM_${c.id}`, 'metadata', `camera volume with profile = ${CAMERA_PROFILES.join('|')}`, profile === undefined ? 'missing' : JSON.stringify(profile))
    }
  }

  // Content cross-check, both directions.
  const ints = [...new Set(byPrefix('INT').map((i) => i.id))]
  for (const id of ints) if (!content.interactables.includes(id)) issue('error', `INT_${id}`, 'content', `content entry interactables.${id}`, 'none', closest(id, content.interactables))
  for (const id of content.interactables) if (!ints.includes(id)) issue('warning', `interactables.${id}`, 'content', `INT_${id} in zone ${zone}`, 'no object', closest(id, ints))

  // Any-object metadata.
  for (const node of nodes) {
    const variant = node.extras.VARIANT
    if (typeof variant === 'string' && !content.facts.includes(variant)) issue('error', node.name, 'metadata', 'VARIANT names a declared fact', variant, closest(variant, content.facts))
    if (node.extras.RAKE !== undefined && !node.hasMaterial) issue('error', node.name, 'metadata', 'RAKE on an object with a material', 'no material')
  }
  return { issues, hooks }
}

/** Formats issues for the dev panel / CI log. */
export function formatIssue(i: LevelIssue): string {
  return `[${i.severity}] ${i.zone}: ${i.object} (${i.rule}) expected ${i.expected}, found ${i.found}${i.suggestion ? `; ${i.suggestion}` : ''}`
}

function nearPrefix(head: string): string | null {
  if (head.length < 2) return null
  const up = head.toUpperCase()
  for (const p of PREFIXES) {
    if (head === p) return null
    if (up === p || (up.startsWith(p) && up.length - p.length <= 4) || (p.length >= 3 && edit(up, p) <= 1)) return p
  }
  return null
}

function closest(target: string, options: readonly string[]): string | undefined {
  let best: string | undefined
  let bestD = Infinity
  for (const o of options) {
    const d = edit(target, o)
    if (d < bestD) [best, bestD] = [o, d]
  }
  return best !== undefined && bestD < target.length && bestD <= Math.max(1, Math.floor(target.length / 3)) ? `did you mean ${best}?` : undefined
}

function edit(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]!
    dp[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j]!
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return dp[b.length]!
}
