import { Commands } from '@shared/commands/commands'
import type { EditorController } from '../editor/EditorController'
import type { CommandContribution, CommandRegistry } from './CommandRegistry'

export class EditorCommands implements CommandContribution {
  constructor(private readonly editor: EditorController) {}

  register(commands: CommandRegistry): void {
    commands.register(Commands.undo.id, () => this.editor.undo())
    commands.register(Commands.redo.id, () => this.editor.redo())
    commands.register(Commands.selectAll.id, () => this.editor.selectAll())
  }
}
