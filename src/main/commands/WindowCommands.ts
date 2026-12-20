import { Commands } from '@shared/commands/commands'
import type { CommandContribution, CommandService } from './CommandService'

export class WindowCommands implements CommandContribution {
  register(commands: CommandService): void {
    commands.register(Commands.toggleAlwaysOnTop.id, ({ window }) => window?.toggleAlwaysOnTop())
    commands.register(Commands.toggleDevTools.id, ({ surface }) =>
      surface?.browserWindow.webContents.toggleDevTools()
    )
  }
}
