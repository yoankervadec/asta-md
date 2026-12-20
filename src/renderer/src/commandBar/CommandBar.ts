import type { KeybindingResolver } from '@shared/keybindings/KeybindingResolver'
import { Store } from '../base/Store'
import type { CommandRegistry } from '../commands/CommandRegistry'
import type { EditorController } from '../editor/EditorController'
import type { CommandBarItem, CommandBarSource } from './CommandBarSource'
import { CommandSource } from './CommandSource'
import { QuickPickSource, type QuickPickOptions } from './QuickPickSource'

export type { CommandBarItem } from './CommandBarSource'

export interface CommandBarState {
  readonly open: boolean
  readonly placeholder: string
  /** Increases each time the bar opens, so the view starts with an empty input. */
  readonly session: number
}

/**
 * The command bar: a minimal input at the bottom left of the window. It lists
 * commands, or the choices of a quick pick (`pick`), depending on its source.
 * This class holds what is listed and what choosing does; the input itself
 * (query, highlighted row) is view state in the CommandBarView component.
 */
export class CommandBar extends Store<CommandBarState> {
  private readonly commandSource: CommandSource
  private source: CommandBarSource | undefined

  constructor(
    commands: CommandRegistry,
    private readonly editor: EditorController,
    keybindings: KeybindingResolver
  ) {
    super({ open: false, placeholder: '', session: 0 })
    this.commandSource = new CommandSource(commands, keybindings)
  }

  showCommands(): void {
    this.open(this.commandSource)
  }

  toggle(): void {
    if (this.current.open) this.hide()
    else this.showCommands()
  }

  /** Lets the user choose one item; undefined if they close the bar instead. */
  pick<T>(options: QuickPickOptions<T>): Promise<T | undefined> {
    return new Promise((resolve) => this.open(new QuickPickSource(options, resolve)))
  }

  /** The row to highlight when the bar opens, if the source has one. */
  get initialKey(): string | undefined {
    return this.source?.initialKey
  }

  search(query: string): CommandBarItem[] {
    return this.source?.search(query) ?? []
  }

  /** Closes the bar first, so a command runs against the focused editor. */
  async accept(item: CommandBarItem): Promise<void> {
    const source = this.source
    if (!source) return
    this.close()
    await source.accept(item)
  }

  /**
   * Closes without a choice, and gives the keyboard back to the editor. With a
   * session, only if that session is still the open one (a late blur from an
   * input that was just replaced must not close its successor).
   */
  hide(session?: number): void {
    const source = this.source
    if (!source || (session !== undefined && session !== this.current.session)) return
    this.close()
    source.cancel()
  }

  private open(source: CommandBarSource): void {
    const previous = this.source
    this.source = source
    previous?.cancel()
    this.update({ open: true, placeholder: source.placeholder, session: this.current.session + 1 })
  }

  private close(): void {
    this.source = undefined
    this.update({ open: false })
    this.editor.focus()
  }
}
