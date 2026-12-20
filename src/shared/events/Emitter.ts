/**
 * A function that undoes a registration (removes a listener, a command, a handler...).
 * Returning one from every `register`/`on` call keeps cleanup uniform across the app.
 */
export type Disposable = () => void

export type Listener<T> = (value: T) => void

/**
 * Minimal typed event emitter, modelled on VS Code's `Emitter<T>`.
 *
 * The owner keeps the emitter private and exposes only `event`, so outside code can
 * subscribe but never fire:
 *
 *   private readonly didSave = new Emitter<string>()
 *   readonly onDidSave = this.didSave.event
 *
 * Works in every process (no Node or DOM dependency).
 */
export class Emitter<T> {
  private readonly listeners = new Set<Listener<T>>()

  readonly event = (listener: Listener<T>): Disposable => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  fire(value: T): void {
    // Copy so a listener can unsubscribe itself while we iterate.
    for (const listener of [...this.listeners]) listener(value)
  }

  dispose(): void {
    this.listeners.clear()
  }
}
