import { Commands } from '@shared/commands/commands'
import type { SettingsService } from '../settings/SettingsService'
import type { WindowManager } from '../windows/WindowManager'
import type { CommandContribution, CommandService } from './CommandService'

export class SettingsCommands implements CommandContribution {
  constructor(
    private readonly windows: WindowManager,
    private readonly settings: SettingsService
  ) {}

  register(commands: CommandService): void {
    // settings.json is edited in Asta itself; saving it applies the changes live.
    commands.register(Commands.openSettingsJson.id, () =>
      this.windows.openFile(this.settings.filePath)
    )
  }
}
