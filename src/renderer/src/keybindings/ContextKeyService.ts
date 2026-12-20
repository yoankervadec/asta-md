import type { Disposable } from '@shared/events/Emitter'

/**
 * Named facts about the current state of the window ("editorHasSelection",
 * later "inTable", "previewVisible"...), used by keybinding `when` clauses.
 *
 * Values are computed on demand by providers, so nothing has to be kept in sync:
 * a feature registers a key once, with a function that reads its own state.
 */
export class ContextKeyService {
  private readonly providers = new Map<string, () => unknown>()

  register(key: string, provider: () => unknown): Disposable {
    if (this.providers.has(key)) throw new Error(`Context key "${key}" is already registered`)
    this.providers.set(key, provider)
    return () => this.providers.delete(key)
  }

  get(key: string): unknown {
    return this.providers.get(key)?.()
  }

  /** Bound function, convenient to pass to WhenExpression.evaluate. */
  readonly lookup = (key: string): unknown => this.get(key)
}
