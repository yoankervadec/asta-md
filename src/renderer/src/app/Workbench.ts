import type { AstaBridge } from '@shared/ipc/bridge'
import type { InitialWindowState } from '@shared/ipc/contract'
import { DEFAULT_KEYBINDINGS } from '@shared/keybindings/defaults'
import type { OperatingSystem } from '@shared/keybindings/KeySequence'
import { CommandRegistry, type CommandContribution } from '../commands/CommandRegistry'
import { DocumentCommands } from '../commands/DocumentCommands'
import { EditorCommands } from '../commands/EditorCommands'
import { FormatCommands } from '../commands/FormatCommands'
import { DocumentSession } from '../document/DocumentSession'
import { baseExtensions } from '../editor/baseExtensions'
import { EditorController } from '../editor/EditorController'
import { EditorOptions } from '../editor/EditorOptions'
import { DocumentFormatter } from '../format/DocumentFormatter'
import { ContextKeyService } from '../keybindings/ContextKeyService'
import { KeybindingService } from '../keybindings/KeybindingService'
import { AppearanceController } from '../settings/AppearanceController'
import { SettingsStore } from '../settings/SettingsStore'
import { UserStyleController } from '../settings/UserStyleController'
import { WindowStateStore } from '../window/WindowStateStore'

/**
 * The renderer's composition root: everything one window needs, created and wired
 * in one place. React components receive the Workbench through context and use its
 * services; they never construct services themselves.
 */
export class Workbench {
  readonly os: OperatingSystem
  readonly commands: CommandRegistry
  readonly contextKeys = new ContextKeyService()
  readonly keybindings: KeybindingService
  readonly settings: SettingsStore
  readonly editorOptions: EditorOptions
  readonly editor: EditorController
  readonly document: DocumentSession
  readonly formatter: DocumentFormatter
  readonly window: WindowStateStore
  readonly appearance: AppearanceController
  readonly userStyles: UserStyleController

  static async create(bridge: AstaBridge): Promise<Workbench> {
    const initial = await bridge.invoke('window:getInitialState')
    return new Workbench(bridge, initial)
  }

  private constructor(bridge: AstaBridge, initial: InitialWindowState) {
    this.os = initial.os
    this.commands = new CommandRegistry(bridge)
    this.settings = new SettingsStore(bridge, initial.settings)
    this.appearance = new AppearanceController(this.settings)
    this.userStyles = new UserStyleController(bridge, initial.styles)
    this.window = new WindowStateStore(bridge, initial.window)

    this.keybindings = new KeybindingService(
      DEFAULT_KEYBINDINGS,
      this.os,
      this.commands,
      this.contextKeys
    )
    this.editorOptions = new EditorOptions(this.settings)
    this.editor = new EditorController(initial.document.content, [
      ...baseExtensions(),
      this.editorOptions.extension(),
      this.keybindings.extension()
    ])
    this.editorOptions.attach(this.editor)
    this.document = new DocumentSession(bridge, this.editor, initial.document)
    this.formatter = new DocumentFormatter(this.editor)
    this.document.addSaveParticipant(() => {
      if (this.settings.current['editor.formatOnSave']) this.formatter.format()
    })

    this.registerContextKeys()
    this.registerCommands([
      new DocumentCommands(this.document),
      new EditorCommands(this.editor, this.editorOptions),
      new FormatCommands(this.formatter)
    ])

    // Requests from the main process.
    bridge.handle('command:execute', (id) => this.commands.executeLocal(id))
    bridge.handle('document:getSnapshot', () => this.document.snapshotForSave())
  }

  /** Facts available to keybinding `when` clauses. */
  private registerContextKeys(): void {
    const keys = this.contextKeys
    keys.register('editorTextFocus', () => this.editor.hasFocus)
    keys.register('editorHasSelection', () => !this.editor.state.selection.main.empty)
    keys.register(
      'editorHasMultipleSelections',
      () => this.editor.state.selection.ranges.length > 1
    )
  }

  private registerCommands(contributions: readonly CommandContribution[]): void {
    for (const contribution of contributions) contribution.register(this.commands)
  }
}
