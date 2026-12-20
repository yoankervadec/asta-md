import type { CommandId } from '@shared/commands/commands'
import type { Disposable } from '@shared/events/Emitter'
import type { AppWindow } from '../windows/AppWindow'
import type { DocumentWindow } from '../windows/DocumentWindow'

export interface CommandContext {
  /** The document the command applies to, if any (none on macOS with all windows closed). */
  readonly window: DocumentWindow | undefined
  /**
   * The window the command was given in: the document's window, or its preview.
   * Commands about the window itself (Close Window...) act on this one.
   */
  readonly surface: AppWindow | undefined
}

export type MainCommandHandler = (context: CommandContext) => unknown

/**
 * Runs commands from the menu bar and from renderers.
 *
 * A command is handled where its work happens: New File and Open need the main
 * process; Save and Undo need the editor, which lives in the renderer. If no main
 * handler is registered, the command is forwarded to the target window's renderer.
 * The renderer does the mirror image, so callers never need to know which side
 * owns a command.
 */
export class CommandService {
  private readonly handlers = new Map<CommandId, MainCommandHandler>()

  register(id: CommandId, handler: MainCommandHandler): Disposable {
    if (this.handlers.has(id)) throw new Error(`Command "${id}" is already registered in main`)
    this.handlers.set(id, handler)
    return () => this.handlers.delete(id)
  }

  async execute(id: CommandId, context: CommandContext): Promise<void> {
    const handler = this.handlers.get(id)
    if (handler) {
      await handler(context)
      return
    }
    // Renderer commands act on the editor, so they only run from the document's
    // own window: Undo or Find given in the preview would act out of sight.
    if (context.window && context.surface === context.window) {
      await context.window.renderer.request('command:execute', id)
      return
    }
    // Normal for renderer commands (Save...) clicked with no window open.
  }
}

/**
 * A group of related commands. Each feature area provides one, and the app's
 * composition root registers them all. New features add a contribution instead
 * of growing a central switch statement.
 */
export interface CommandContribution {
  register(commands: CommandService): void
}
