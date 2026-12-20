import type { CommandId } from '@shared/commands/commands'
import type { Disposable } from '@shared/events/Emitter'
import type { AstaBridge } from '@shared/ipc/bridge'

/**
 * A command's implementation. Returning `false` means "nothing to do here" (e.g.
 * Escape with a single cursor): the key press that triggered it is then passed on.
 */
export type CommandHandler = () => unknown

/**
 * The renderer side of the command system (see CommandService in main).
 *
 * `execute` runs a command from anywhere in the UI: locally if this window has a
 * handler, otherwise in the main process. `executeLocal` is what the main process
 * calls; it never forwards, so a command neither side knows cannot loop.
 */
export class CommandRegistry {
  private readonly handlers = new Map<CommandId, CommandHandler>()

  constructor(private readonly bridge: AstaBridge) {}

  register(id: CommandId, handler: CommandHandler): Disposable {
    if (this.handlers.has(id)) throw new Error(`Command "${id}" is already registered`)
    this.handlers.set(id, handler)
    return () => this.handlers.delete(id)
  }

  has(id: CommandId): boolean {
    return this.handlers.has(id)
  }

  async execute(id: CommandId): Promise<void> {
    if (this.handlers.has(id)) return this.executeLocal(id)
    await this.bridge.invoke('command:execute', id)
  }

  /**
   * For key handlers, which must answer synchronously whether they handled the key.
   * Returns false only when a local handler explicitly returned false.
   */
  tryExecute(id: CommandId): boolean {
    const handler = this.handlers.get(id)
    if (!handler) {
      void this.bridge.invoke('command:execute', id)
      return true
    }
    const result = handler()
    if (result === false) return false
    if (result instanceof Promise) result.catch((error) => console.error(`[commands] ${id}`, error))
    return true
  }

  async executeLocal(id: CommandId): Promise<void> {
    const handler = this.handlers.get(id)
    if (!handler) {
      console.warn(`[commands] No handler for "${id}"`)
      return
    }
    await handler()
  }
}

/** A group of related renderer commands; see CommandContribution in main. */
export interface CommandContribution {
  register(commands: CommandRegistry): void
}
