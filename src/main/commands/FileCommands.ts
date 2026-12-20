import { Commands } from '@shared/commands/commands'
import type { WindowManager } from '../windows/WindowManager'
import type { CommandContribution, CommandService } from './CommandService'

export class FileCommands implements CommandContribution {
  constructor(private readonly windows: WindowManager) {}

  register(commands: CommandService): void {
    commands.register(Commands.newFile.id, () => this.windows.createUntitled())
    commands.register(Commands.openFile.id, () => this.windows.showOpenDialog())
    commands.register(Commands.closeWindow.id, ({ surface }) => surface?.close())
  }
}
