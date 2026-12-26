/**
 * Typed publish/subscribe bus (architecture §6.3). Systems talk through
 * events and facts, not each other's internals. Pass an AbortSignal (e.g. a
 * zone disposer's) and the subscription ends with its owner.
 */
export class EventBus<Events extends Record<string, unknown>> {
  private readonly handlers = new Map<keyof Events, Set<(payload: never) => void>>()

  on<K extends keyof Events>(type: K, handler: (payload: Events[K]) => void, signal?: AbortSignal): () => void {
    let set = this.handlers.get(type)
    if (!set) this.handlers.set(type, (set = new Set()))
    set.add(handler as (payload: never) => void)
    const off = () => set.delete(handler as (payload: never) => void)
    signal?.addEventListener('abort', off, { once: true })
    return off
  }

  emit<K extends keyof Events>(type: K, payload: Events[K]): void {
    // Copy so handlers can unsubscribe while being called.
    for (const h of [...(this.handlers.get(type) ?? [])]) (h as (p: Events[K]) => void)(payload)
  }

  /** Number of live handlers (leak checks). */
  get size(): number {
    let n = 0
    for (const s of this.handlers.values()) n += s.size
    return n
  }
}
