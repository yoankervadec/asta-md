import { shell } from 'electron'
import { mkdir } from 'node:fs/promises'
import { Commands } from '@shared/commands/commands'
import type { Environment } from '../environments/Environment'
import type { EnvironmentService } from '../environments/EnvironmentService'
import type { DocumentWindow } from '../windows/DocumentWindow'
import type { WindowManager } from '../windows/WindowManager'
import type { CommandContribution, CommandService } from './CommandService'

/**
 * Opening an environment's files. Like settings.json, they are edited in Asta
 * itself and apply as soon as they are saved. Changing a document's environment
 * edits its front matter, so that command lives in the renderer.
 */
export class EnvironmentCommands implements CommandContribution {
  constructor(
    private readonly windows: WindowManager,
    private readonly environments: EnvironmentService
  ) {}

  register(commands: CommandService): void {
    commands.register(Commands.openEnvironmentSettings.id, ({ window }) =>
      this.openFile(window, (e) => e.settingsPath)
    )
    commands.register(Commands.openEnvironmentStylesheet.id, ({ window }) =>
      this.openFile(window, (e) => e.stylePath)
    )
    commands.register(Commands.openEnvironmentPreviewStylesheet.id, ({ window }) =>
      this.openFile(window, (e) => e.previewStylePath)
    )
    commands.register(Commands.revealEnvironmentsFolder.id, async () => {
      await mkdir(this.environments.directory, { recursive: true })
      await shell.openPath(this.environments.directory)
    })
  }

  /**
   * Opens one of the window's environment files, creating the environment if its
   * name has no folder yet. Without an environment, offers to pick one first.
   */
  private async openFile(
    window: DocumentWindow | undefined,
    pathOf: (environment: Environment) => string
  ): Promise<void> {
    if (!window) return
    const name = window.environment.name
    if (!name) {
      await window.renderer.request('command:execute', Commands.changeEnvironment.id)
      return
    }
    const environment = await this.environments.create(name)
    await window.environment.refresh()
    await this.windows.openFile(pathOf(environment))
  }
}
