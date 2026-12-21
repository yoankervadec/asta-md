import { Commands } from '@shared/commands/commands'
import type { AppUpdater } from '../update/AppUpdater'
import type { WelcomeTour } from '../welcome/WelcomeTour'
import type { WindowManager } from '../windows/WindowManager'
import type { CommandContribution, CommandService } from './CommandService'

export class HelpCommands implements CommandContribution {
  constructor(
    private readonly windows: WindowManager,
    private readonly welcome: WelcomeTour,
    private readonly updater: AppUpdater
  ) {}

  register(commands: CommandService): void {
    commands.register(Commands.showWelcome.id, async () => {
      // A tour already open may hold the reader's unsaved edits: bring it to the
      // front as it is. Otherwise start again from a fresh copy.
      const path = this.windows.withPath(this.welcome.path)
        ? this.welcome.path
        : await this.welcome.writeFreshCopy()
      await this.windows.openFile(path)
    })
    commands.register(Commands.checkForUpdates.id, ({ surface }) =>
      this.updater.check(surface?.browserWindow)
    )
  }
}
