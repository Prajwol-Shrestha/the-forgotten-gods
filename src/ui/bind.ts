import { useSyncExternalStore } from 'react'
import type { Store } from './store'

/** The only place that knows how React subscribes to game stores. */
export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}
