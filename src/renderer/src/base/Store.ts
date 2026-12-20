import { useSyncExternalStore } from 'react'

/**
 * Base class for renderer services that hold state the UI displays.
 *
 * Services stay plain classes (no React inside); React components read them with
 * `useStore(store)`, which re-renders only when the state object changes. State is
 * replaced, never mutated, so React can compare by reference.
 */
export abstract class Store<T extends object> {
  private readonly listeners = new Set<() => void>()

  protected constructor(private state: T) {}

  get current(): T {
    return this.state
  }

  /** Arrow functions so React can pass them around without losing `this`. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  readonly getSnapshot = (): T => this.state

  protected update(patch: Partial<T>): void {
    const changed = (Object.keys(patch) as (keyof T)[]).some((k) => patch[k] !== this.state[k])
    if (!changed) return
    this.state = { ...this.state, ...patch }
    for (const listener of [...this.listeners]) listener()
  }
}

export function useStore<T extends object>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}
