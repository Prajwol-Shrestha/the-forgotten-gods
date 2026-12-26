/** Minimal external store consumed via useSyncExternalStore (architecture §22.4). */
export interface Store<T> {
  getSnapshot(): T
  subscribe(listener: () => void): () => void
}

export interface WritableStore<T> extends Store<T> {
  set(next: Partial<T>): void
}

export function createStore<T extends object>(initial: T): WritableStore<T> {
  let state = initial
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    set(next) {
      const changed = (Object.keys(next) as (keyof T)[]).some((k) => next[k] !== state[k])
      if (!changed) return
      state = { ...state, ...next }
      for (const l of listeners) l()
    },
  }
}
