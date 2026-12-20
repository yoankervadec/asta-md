import type { OperatingSystem } from '@shared/keybindings/KeySequence'
import type { AstaBridge } from '@shared/ipc/bridge'
import type { InitialWindowState } from '@shared/ipc/contract'
import { CommandRegistry, type CommandContribution } from '../commands/CommandRegistry'
import { DocumentCommands } from '../commands/DocumentCommands'
import { EditorCommands } from '../commands/EditorCommands'
import { DocumentSession } from '../document/DocumentSession'
import { EditorController } from '../editor/EditorController'
import { AppearanceController } from '../settings/AppearanceController'
import { SettingsStore } from '../settings/SettingsStore'
import { WindowStateStore } from '../window/WindowStateStore'

/**
 * The renderer's composition root: everything one window needs, created and wired
 * in one place. React components receive the Workbench through context and use its
 * services; they never construct services themselves.
 */
export class Workbench {
  readonly os: OperatingSystem
  readonly commands: CommandRegistry
  readonly editor: EditorController
  readonly document: DocumentSession
  readonly window: WindowStateStore
  readonly settings: SettingsStore
  readonly appearance: AppearanceController

  static async create(bridge: AstaBridge): Promise<Workbench> {
    const initial = await bridge.invoke('window:getInitialState')
    return new Workbench(bridge, initial)
  }

  private constructor(bridge: AstaBridge, initial: InitialWindowState) {
    this.os = initial.os
    this.commands = new CommandRegistry(bridge)
    this.editor = new EditorController(initial.document.content)
    this.document = new DocumentSession(bridge, this.editor, initial.document)
    this.window = new WindowStateStore(bridge, initial.window)
    this.settings = new SettingsStore(bridge, initial.settings)
    this.appearance = new AppearanceController(this.settings)

    this.registerCommands([new DocumentCommands(this.document), new EditorCommands(this.editor)])

    // Requests from the main process.
    bridge.handle('command:execute', (id) => this.commands.executeLocal(id))
    bridge.handle('document:getSnapshot', () => this.document.takeSnapshot())
  }

  private registerCommands(contributions: readonly CommandContribution[]): void {
    for (const contribution of contributions) contribution.register(this.commands)
  }
}
