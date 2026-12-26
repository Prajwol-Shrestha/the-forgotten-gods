import type { EventBus } from './events'

/**
 * Facts: the single narrative truth (architecture §6). A flat map of typed
 * values whose keys come from a registry, so unknown keys are compile errors.
 */
export type FactDef =
  | { type: 'boolean'; default: boolean }
  | { type: 'number'; default: number; min?: number; max?: number }
  | { type: 'string'; default: string; options?: readonly string[] }

export type FactRegistry = Record<string, FactDef>

export type FactValue<D extends FactDef> = D['default'] extends boolean ? boolean : D['default'] extends number ? number : string

export type FactValues<R extends FactRegistry> = { [K in keyof R]: FactValue<R[K]> }

export interface FactChange<R extends FactRegistry> {
  key: keyof R & string
  value: FactValues<R>[keyof R]
  previous: FactValues<R>[keyof R]
  source: string
}

export type FactEvents<R extends FactRegistry> = { 'fact:changed': FactChange<R> }

/** Conditions: one language for every gate (§6.2). */
export type Condition<R extends FactRegistry> =
  | { fact: keyof R & string; op: '==' | '!=' | '>=' | '<='; value: boolean | number | string }
  | { all: Condition<R>[] }
  | { any: Condition<R>[] }
  | { not: Condition<R> }
  | { count: (keyof R & string)[]; atLeast: number }

export class Facts<R extends FactRegistry> {
  private values: Record<string, boolean | number | string>
  /** Who last set each key (debug overlay). */
  readonly sources = new Map<string, string>()

  constructor(
    readonly registry: R,
    private readonly events?: EventBus<FactEvents<R>>,
  ) {
    this.values = defaults(registry)
  }

  get<K extends keyof R & string>(key: K): FactValues<R>[K] {
    return this.values[key] as FactValues<R>[K]
  }

  set<K extends keyof R & string>(key: K, value: FactValues<R>[K], source: string): void {
    const def = this.registry[key]
    if (!def) throw new Error(`Unknown fact "${key}"`) // only reachable from untyped callers
    const problem = checkValue(def, value)
    if (problem) throw new Error(`Fact "${key}": ${problem} (from ${source})`)
    const previous = this.values[key] as FactValues<R>[K]
    if (previous === value) return
    this.values[key] = value
    this.sources.set(key, source)
    this.events?.emit('fact:changed', { key, value, previous, source })
  }

  evaluate(c: Condition<R>): boolean {
    if ('all' in c) return c.all.every((x) => this.evaluate(x))
    if ('any' in c) return c.any.some((x) => this.evaluate(x))
    if ('not' in c) return !this.evaluate(c.not)
    if ('count' in c) return c.count.filter((k) => Boolean(this.values[k])).length >= c.atLeast
    const v = this.values[c.fact]
    switch (c.op) {
      case '==': return v === c.value
      case '!=': return v !== c.value
      case '>=': return (v as number) >= (c.value as number)
      case '<=': return (v as number) <= (c.value as number)
    }
  }

  snapshot(): Record<string, boolean | number | string> {
    return { ...this.values }
  }

  /** Replaces all values; input must already be validated (see validateFacts). */
  restore(values: Record<string, boolean | number | string>): void {
    this.values = { ...defaults(this.registry), ...values }
    this.sources.clear()
  }
}

export function defaults(registry: FactRegistry): Record<string, boolean | number | string> {
  const out: Record<string, boolean | number | string> = {}
  for (const [k, d] of Object.entries(registry)) out[k] = d.default
  return out
}

/** Returns a description of what's wrong with a value, or null if valid. */
export function checkValue(def: FactDef, value: unknown): string | null {
  if (typeof value !== def.type) return `expected ${def.type}, got ${typeof value}`
  if (def.type === 'number') {
    const n = value as number
    if (!Number.isFinite(n)) return 'not a finite number'
    if (def.min !== undefined && n < def.min) return `${n} below min ${def.min}`
    if (def.max !== undefined && n > def.max) return `${n} above max ${def.max}`
  }
  if (def.type === 'string' && def.options && !def.options.includes(value as string)) {
    return `"${value as string}" not one of ${def.options.join(', ')}`
  }
  return null
}

/**
 * Validates loaded fact values against the registry (save step 3, §13.1):
 * unknown keys dropped, bad values reset to default, missing keys defaulted.
 */
export function validateFacts(
  registry: FactRegistry,
  input: Record<string, unknown>,
): { values: Record<string, boolean | number | string>; warnings: string[] } {
  const values = defaults(registry)
  const warnings: string[] = []
  for (const [k, v] of Object.entries(input)) {
    const def = registry[k]
    if (!def) {
      warnings.push(`dropped unknown fact "${k}"`)
      continue
    }
    const problem = checkValue(def, v)
    if (problem) warnings.push(`reset "${k}" to default: ${problem}`)
    else values[k] = v as boolean | number | string
  }
  return { values, warnings }
}
