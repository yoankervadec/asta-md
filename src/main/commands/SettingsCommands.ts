import { Commands } from '@shared/commands/commands'
import type { SettingsService } from '../settings/SettingsService'
import type { UserStyleService } from '../styles/UserStyleService'
import type { WindowManager } from '../windows/WindowManager'
import type { CommandContribution, CommandService } from './CommandService'

/** Preference files are edited in Asta itself; saving them applies the changes live. */
export class SettingsCommands implements CommandContribution {
  constructor(
    private readonly windows: WindowManager,
    private readonly settings: SettingsService,
    private readonly styles: UserStyleService
  ) {}

  register(commands: CommandService): void {
    commands.register(Commands.openSettingsJson.id, () =>
      this.windows.openFile(this.settings.filePath)
    )
    commands.register(Commands.openEditorStylesheet.id, () =>
      this.windows.openFile(this.styles.pathOf('editor'))
    )
    commands.register(Commands.openPreviewStylesheet.id, () =>
      this.windows.openFile(this.styles.pathOf('preview'))
    )
  }
}
