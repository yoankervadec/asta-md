import { Commands } from '@shared/commands/commands'
import type { WorkbenchLayout } from '../app/WorkbenchLayout'
import type { CommandBar } from '../commandBar/CommandBar'
import type { CommandContribution, CommandRegistry } from './CommandRegistry'

export class ViewCommands implements CommandContribution {
  constructor(
    private readonly commandBar: CommandBar,
    private readonly layout: WorkbenchLayout
  ) {}

  register(commands: CommandRegistry): void {
    commands.register(Commands.showCommands.id, () => this.commandBar.toggle())
    commands.register(Commands.toggleStatusBar.id, () => this.layout.toggleStatusBar())
  }
}
